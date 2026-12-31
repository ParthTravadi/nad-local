/**
 * @license
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Search, WifiOff, X } from 'lucide-react';
import type {
  ByokConfig,
  GlossaryEntry,
  MeetingRecord,
  NavSection,
  UiLocale,
} from './types';
import { UI_STRINGS } from './i18n/labels';
import { createSeedMeetings, DEFAULT_GLOSSARY } from './data/seed';
import {
  deleteMeetingById,
  loadAllMeetings,
  loadGlossary,
  loadUiLocale,
  saveAudioBlob,
  saveGlossary,
  saveMeeting,
  saveUiLocale,
  wipeAllLocalData,
} from './utils/storage-db';
import {
  clearByokKey,
  DEFAULT_BYOK_CONFIG,
  loadByokConfig,
  saveByokConfig,
} from './utils/engines';
import { formatDuration } from './utils/minutes';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { TopBar } from './components/TopBar';
import { MobileNav } from './components/MobileNav';
import { CaptureStudio } from './components/CaptureStudio';
import { MeetingDetail } from './components/MeetingDetail';
import { LibraryView } from './components/LibraryView';
import { SettingsView } from './components/SettingsView';

const LS_SAMPLES_DISMISSED_KEY = 'nad_samples_dismissed_v1';

export default function App() {
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [showCapture, setShowCapture] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('workspace');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [uiLocale, setUiLocale] = useState<UiLocale>('en');
  const [glossary, setGlossary] = useState<GlossaryEntry[]>(DEFAULT_GLOSSARY);
  const [byokConfig, setByokConfig] = useState<ByokConfig>(DEFAULT_BYOK_CONFIG);
  const [isLoading, setIsLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);

  const isOnline = useOnlineStatus();
  const { isInstallable, install } = usePWAInstall();
  const strings = UI_STRINGS[uiLocale];

  const notify = useCallback((message: string) => {
    setToastMsg(message);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    let mounted = true;
    setUiLocale(loadUiLocale());
    setGlossary(loadGlossary(DEFAULT_GLOSSARY));
    setByokConfig(loadByokConfig());

    void (async () => {
      try {
        let loaded = await loadAllMeetings();
        const samplesDismissed =
          typeof localStorage !== 'undefined' &&
          localStorage.getItem(LS_SAMPLES_DISMISSED_KEY) === '1';
        if (loaded.length === 0 && !samplesDismissed) {
          const seeded = createSeedMeetings();
          for (const rec of seeded) {
            await saveMeeting(rec);
          }
          loaded = seeded;
        }
        if (mounted) {
          setMeetings(loaded);
          setSelectedMeetingId(loaded[0]?.id ?? null);
          setShowCapture(loaded.length === 0);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const handleChangeUiLocale = (locale: UiLocale) => {
    setUiLocale(locale);
    saveUiLocale(locale);
  };

  const handleSaveGlossary = (entries: GlossaryEntry[]) => {
    setGlossary(entries);
    saveGlossary(entries);
  };

  const handleSaveByok = (cfg: ByokConfig) => {
    setByokConfig(cfg);
    saveByokConfig(cfg);
  };

  const handleClearByok = () => {
    const reset = { ...DEFAULT_BYOK_CONFIG };
    setByokConfig(reset);
    clearByokKey();
  };

  const handleCreateMeeting = async (meeting: MeetingRecord, audioBlob?: Blob) => {
    await saveMeeting(meeting);
    if (audioBlob) {
      await saveAudioBlob(meeting.id, audioBlob);
    }
    setMeetings((prev) => [meeting, ...prev.filter((m) => m.id !== meeting.id)]);
    setSelectedMeetingId(meeting.id);
    setShowCapture(false);
    setActiveSection('workspace');
    notify(`Saved "${meeting.title}" locally.`);
  };

  const handleUpdateMeeting = async (updated: MeetingRecord) => {
    setMeetings((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    await saveMeeting(updated);
  };

  const handleDeleteMeeting = async (id: string) => {
    await deleteMeetingById(id);
    setMeetings((prev) => {
      const next = prev.filter((m) => m.id !== id);
      if (selectedMeetingId === id) {
        setSelectedMeetingId(next[0]?.id ?? null);
        if (next.length === 0) setShowCapture(true);
      }
      return next;
    });
    notify('Deleted meeting from local storage.');
  };

  const handleImportBackup = async (
    importedMeetings: MeetingRecord[],
    importedGlossary?: GlossaryEntry[]
  ) => {
    for (const m of importedMeetings) {
      await saveMeeting(m);
    }
    if (Array.isArray(importedGlossary) && importedGlossary.length > 0) {
      handleSaveGlossary(importedGlossary);
    }
    const refreshed = await loadAllMeetings();
    setMeetings(refreshed);
    if (refreshed[0]) {
      setSelectedMeetingId(refreshed[0].id);
      setShowCapture(false);
    }
  };

  const handleClearSamples = async () => {
    const sampleIds = meetings.filter((m) => m.isSample).map((m) => m.id);
    if (sampleIds.length === 0) return;
    for (const id of sampleIds) {
      await deleteMeetingById(id);
    }
    try {
      localStorage.setItem(LS_SAMPLES_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage quota errors
    }
    setMeetings((prev) => {
      const next = prev.filter((m) => !m.isSample);
      if (selectedMeetingId && sampleIds.includes(selectedMeetingId)) {
        setSelectedMeetingId(next[0]?.id ?? null);
        if (next.length === 0) setShowCapture(true);
      }
      return next;
    });
    notify(`Cleared ${sampleIds.length} sample meeting${sampleIds.length === 1 ? '' : 's'}.`);
  };

  const handleWipeAllData = async () => {
    await wipeAllLocalData();
    try {
      localStorage.setItem(LS_SAMPLES_DISMISSED_KEY, '1');
    } catch {
      // Ignore
    }
    setMeetings([]);
    setSelectedMeetingId(null);
    setGlossary(DEFAULT_GLOSSARY);
    setByokConfig(DEFAULT_BYOK_CONFIG);
    setShowCapture(true);
    setActiveSection('workspace');
    notify('Cleared all local meetings, audio, glossary, and keys.');
  };

  const filteredSidebarMeetings = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return meetings;
    return meetings.filter((m) =>
      `${m.title} ${m.language} ${m.speakers.map((s) => s.label).join(' ')}`
        .toLowerCase()
        .includes(q)
    );
  }, [meetings, sidebarSearch]);

  const selectedMeeting = meetings.find((m) => m.id === selectedMeetingId) ?? null;

  const openNewMeeting = () => {
    setActiveSection('workspace');
    setShowCapture(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <TopBar
        activeSection={activeSection}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          if (sec === 'workspace' && !selectedMeeting && meetings.length === 0) {
            setShowCapture(true);
          }
        }}
        onNewMeeting={openNewMeeting}
        strings={strings}
      />

      {!isOnline && (
        <div
          role="status"
          className="bg-warn-soft text-warn border-b border-warn/20 px-4 py-2 text-center text-xs font-medium flex items-center justify-center gap-2"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{strings.offlineBanner}</span>
        </div>
      )}

      {isInstallable && !installDismissed && (
        <div className="bg-brand-soft border-b border-brand/20 px-4 py-2">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-medium text-ink">
              Install <span className="text-brand font-semibold">Nād.local</span> for faster launch &amp; offline access.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void install()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover cursor-pointer whitespace-nowrap min-h-[34px]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {strings.installApp}
              </button>
              <button
                type="button"
                onClick={() => setInstallDismissed(true)}
                aria-label="Dismiss install banner"
                className="rounded-lg p-1.5 text-ink-muted hover:text-ink hover:bg-surface/70 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
        {isLoading ? (
          <div className="mx-auto max-w-4xl space-y-4 py-8">
            <div className="h-8 w-64 rounded-md bg-line/60 animate-pulse" />
            <div className="h-44 w-full rounded-xl bg-surface border border-line" />
            <div className="h-28 w-full rounded-xl bg-surface border border-line" />
          </div>
        ) : activeSection === 'workspace' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[300px_1fr] items-start">
            {/* Desktop Sidebar: Meeting List */}
            <aside
              aria-label="Saved meetings"
              className="hidden lg:flex flex-col gap-3 rounded-xl border border-line bg-surface p-3.5 sticky top-[76px] max-h-[calc(100vh-110px)]"
            >
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder="Filter meetings..."
                  aria-label="Filter sidebar meetings"
                  className="w-full rounded-lg border border-line bg-canvas pl-8 pr-2.5 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface"
                />
              </div>

              <div className="overflow-y-auto subtle-scroll space-y-1 pr-0.5">
                {filteredSidebarMeetings.length === 0 ? (
                  <p className="px-2 py-6 text-center text-xs text-ink-muted">
                    No matching meetings.
                  </p>
                ) : (
                  filteredSidebarMeetings.map((m) => {
                    const active = !showCapture && m.id === selectedMeetingId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSelectedMeetingId(m.id);
                          setShowCapture(false);
                        }}
                        className={`w-full text-left rounded-lg px-3 py-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-brand-soft text-brand'
                            : 'text-ink hover:bg-surface-subtle'
                        }`}
                      >
                        <span className="block line-clamp-2 text-sm font-medium leading-snug">
                          {m.title}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-ink-muted tabular-nums">
                          {m.language.toUpperCase()} · {formatDuration(m.durationSec)} ·{' '}
                          {m.speakers.length} spk
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Primary Workspace Column */}
            <div className="min-w-0">
              {showCapture || !selectedMeeting ? (
                <CaptureStudio
                  glossary={glossary}
                  strings={strings}
                  onCreateMeeting={handleCreateMeeting}
                  showCancel={Boolean(selectedMeeting)}
                  onCancel={() => setShowCapture(false)}
                />
              ) : (
                <MeetingDetail
                  meeting={selectedMeeting}
                  glossary={glossary}
                  byokConfig={byokConfig}
                  strings={strings}
                  onUpdateMeeting={handleUpdateMeeting}
                  onDeleteMeeting={handleDeleteMeeting}
                  onNotify={notify}
                />
              )}
            </div>
          </div>
        ) : activeSection === 'library' ? (
          <LibraryView
            meetings={meetings}
            glossary={glossary}
            strings={strings}
            onOpenMeeting={(id) => {
              setSelectedMeetingId(id);
              setShowCapture(false);
              setActiveSection('workspace');
            }}
            onDeleteMeeting={handleDeleteMeeting}
            onImportBackup={handleImportBackup}
            onClearSamples={handleClearSamples}
            onNotify={notify}
          />
        ) : (
          <SettingsView
            meetings={meetings}
            uiLocale={uiLocale}
            onChangeUiLocale={handleChangeUiLocale}
            glossary={glossary}
            onSaveGlossary={handleSaveGlossary}
            byokConfig={byokConfig}
            onSaveByok={handleSaveByok}
            onClearByok={handleClearByok}
            onWipeAllData={handleWipeAllData}
            strings={strings}
            onNotify={notify}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-line bg-surface/60">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-8 py-4 text-xs text-ink-muted">
          <span>Nād.local · Private Offline Meeting Minutes · Open Source (GPL-3.0)</span>
          <span>Zero backend audio storage · Built for English, Hindi & Gujarati teams</span>
        </div>
      </footer>

      <MobileNav
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        strings={strings}
      />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
