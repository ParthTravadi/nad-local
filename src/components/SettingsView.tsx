import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, Plus, Shield, Trash2 } from 'lucide-react';
import type { ByokConfig, GlossaryEntry, MeetingRecord, UiLocale } from '../types';
import type { UiStrings } from '../i18n/labels';
import { calculateSavings, formatDuration } from '../utils/minutes';
import { detectDeviceCapabilities } from '../utils/engines';
import {
  formatBytes,
  getStorageStatus,
  requestPersistentStorage,
} from '../utils/storage-db';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface SettingsViewProps {
  meetings: MeetingRecord[];
  uiLocale: UiLocale;
  onChangeUiLocale: (locale: UiLocale) => void;
  glossary: GlossaryEntry[];
  onSaveGlossary: (entries: GlossaryEntry[]) => void;
  byokConfig: ByokConfig;
  onSaveByok: (cfg: ByokConfig) => void;
  onClearByok: () => void;
  onWipeAllData: () => Promise<void>;
  strings: UiStrings;
  onNotify: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  meetings,
  uiLocale,
  onChangeUiLocale,
  glossary,
  onSaveGlossary,
  byokConfig,
  onSaveByok,
  onClearByok,
  onWipeAllData,
  strings,
  onNotify,
}) => {
  const [wrongTerm, setWrongTerm] = useState('');
  const [rightTerm, setRightTerm] = useState('');
  const [storageInfo, setStorageInfo] = useState({ usageBytes: 0, quotaBytes: 0, persisted: false });
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [hoursPerMonth, setHoursPerMonth] = useState(20);
  const [seats, setSeats] = useState(5);
  const [localSharePct, setLocalSharePct] = useState(80);

  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const caps = useMemo(() => detectDeviceCapabilities(), []);
  const savings = useMemo(
    () => calculateSavings(hoursPerMonth, seats, localSharePct),
    [hoursPerMonth, seats, localSharePct]
  );
  const realMeetings = useMemo(() => meetings.filter((m) => !m.isSample), [meetings]);
  const totalSec = useMemo(
    () => realMeetings.reduce((sum, m) => sum + (m.durationSec || 0), 0),
    [realMeetings]
  );
  const formatInr = (num: number) => `₹${num.toLocaleString('en-IN')}`;

  useEffect(() => {
    void getStorageStatus().then(setStorageInfo);
  }, []);

  const handleAddGlossary = () => {
    const w = wrongTerm.trim();
    const r = rightTerm.trim();
    if (!w || !r) return;
    const next = [...glossary, { id: `gl-${Date.now()}`, wrong: w, right: r }];
    onSaveGlossary(next);
    setWrongTerm('');
    setRightTerm('');
    onNotify(`Added glossary rule "${w} → ${r}".`);
  };

  const handleRemoveGlossary = (id: string) => {
    onSaveGlossary(glossary.filter((g) => g.id !== id));
  };

  const handleRequestPersist = async () => {
    const ok = await requestPersistentStorage();
    const status = await getStorageStatus();
    setStorageInfo(status);
    onNotify(
      ok
        ? 'Browser granted persistent local storage.'
        : 'Browser kept best-effort storage. Installing Nād.local to your Home Screen helps protect local data.'
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">Settings & Privacy</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Control UI language, MSME glossary rules, optional BYOK routing, and local device storage.
        </p>
      </div>

      {/* UI Language & Install */}
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Display Language (Primary Controls)</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Makes key buttons comfortable for English, Hindi, and Gujarati teams.
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-surface-subtle p-1 border border-line">
            {(
              [
                { id: 'en', label: 'English' },
                { id: 'hi', label: 'हिन्दी' },
                { id: 'gu', label: 'ગુજરાતી' },
              ] as Array<{ id: UiLocale; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeUiLocale(opt.id)}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer min-h-[36px] ${
                  uiLocale === opt.id ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* In-App PWA Install UI */}
        {!isInstalled && (
          <div className="border-t border-line pt-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-ink">Install Nād.local as an Offline App</p>
              <p className="text-xs text-ink-muted">
                Protects local storage on mobile and launches standalone without browser bars.
              </p>
            </div>
            {isInstallable ? (
              <button
                type="button"
                onClick={() => void install()}
                className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {strings.installApp}
              </button>
            ) : isIOS ? (
              <button
                type="button"
                onClick={() => setShowIosGuide((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                Install on iPhone / iPad
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowInstallHelp((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                {showInstallHelp ? 'Hide Steps' : isAndroid ? 'How to Install' : 'Install Steps'}
              </button>
            )}
          </div>
        )}

        {showIosGuide && (
          <div className="rounded-lg bg-surface-subtle p-4 text-sm text-ink-secondary">
            1. Tap the <strong>Share</strong> button in Safari. 2. Choose{' '}
            <strong>Add to Home Screen</strong>. 3. Open Nād.local from your Home Screen for standalone
            offline storage.
          </div>
        )}

        {!isInstalled && !isInstallable && !isIOS && showInstallHelp && (
          <div className="rounded-lg bg-surface-subtle p-4 text-sm text-ink-secondary space-y-2">
            <p className="font-medium text-ink">
              {isAndroid ? 'Installing on Android Chrome' : 'Installing on Desktop / Android'}
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs leading-relaxed">
              <li>
                <strong>Incognito mode blocks installation:</strong> Chrome disables app installation
                and offline service workers in Incognito tabs. Open Nād.local in a{' '}
                <strong>normal tab</strong>.
              </li>
              <li>
                Tap the browser menu (<strong>⋮</strong>) →{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </li>
              <li>
                If you dismissed the prompt earlier, refresh the page in a normal tab after visiting
                once—or check if Nād.local is already in your app drawer.
              </li>
            </ul>
          </div>
        )}
      </section>

      {/* MSME Custom Glossary */}
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-ink">MSME Custom Glossary</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Automatically fixes recurring product names, client terms, GST, and UPI formatting locally.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={wrongTerm}
            onChange={(e) => setWrongTerm(e.target.value)}
            placeholder="Heard / typed (e.g., जीएसटी, જીએસટી or ji es ti)"
            aria-label="Term to replace"
            className="flex-1 min-w-[160px] rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-brand focus:bg-surface"
          />
          <input
            type="text"
            value={rightTerm}
            onChange={(e) => setRightTerm(e.target.value)}
            placeholder="Replace with (e.g., GST)"
            aria-label="Replacement term"
            className="flex-1 min-w-[160px] rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-brand focus:bg-surface"
          />
          <button
            type="button"
            onClick={handleAddGlossary}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Rule
          </button>
        </div>

        <ul className="divide-y divide-line border-t border-line">
          {glossary.map((g) => (
            <li key={g.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0 truncate">
                <span className="font-mono text-ink-muted">{g.wrong}</span>
                <span className="mx-2 text-ink-muted">→</span>
                <span className="font-medium text-ink">{g.right}</span>
                {g.note && <span className="ml-2 text-xs text-ink-muted">· {g.note}</span>}
              </div>
              <button
                type="button"
                onClick={() => handleRemoveGlossary(g.id)}
                aria-label={`Remove rule ${g.wrong}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:text-danger cursor-pointer shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Optional BYOK Cloud Connector (Static GitHub Pages Mode) */}
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink flex items-center gap-2">
              <Shield className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
              Optional BYOK Smart Summary Mode
            </h2>
            <p className="text-xs text-ink-muted mt-0.5 max-w-2xl">
              Off by default. For static GitHub Pages deployments, you can optionally paste your own
              provider key to refine summaries on code-switched Hinglish/Gujlish transcripts. Keys
              stay in your browser session only and are never sent to any Nād.local server.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-sm font-medium text-ink cursor-pointer select-none">
            <input
              type="checkbox"
              checked={byokConfig.enabled}
              onChange={(e) => onSaveByok({ ...byokConfig, enabled: e.target.checked })}
              className="h-4 w-4 accent-brand rounded"
            />
            Enable BYOK
          </label>
        </div>

        {byokConfig.enabled && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-line pt-4">
          <div className="space-y-1">
            <label htmlFor="byok-provider" className="block text-xs font-medium text-ink-muted">
              Provider protocol
            </label>
            <select
              id="byok-provider"
              value={byokConfig.provider}
              onChange={(e) => {
                const provider = e.target.value as ByokConfig['provider'];
                onSaveByok({
                  ...byokConfig,
                  provider,
                  endpoint:
                    provider === 'gemini'
                      ? 'https://generativelanguage.googleapis.com/v1beta'
                      : 'https://api.openai.com/v1',
                  model: provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini',
                });
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink"
            >
              <option value="gemini">Google Gemini REST API</option>
              <option value="openai-compatible">OpenAI-Compatible Endpoint</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="byok-model" className="block text-xs font-medium text-ink-muted">
              Model name
            </label>
            <input
              id="byok-model"
              type="text"
              value={byokConfig.model}
              onChange={(e) => onSaveByok({ ...byokConfig, model: e.target.value })}
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-mono text-ink"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="byok-endpoint" className="block text-xs font-medium text-ink-muted">
              API base URL (must allow browser CORS or point to your private proxy)
            </label>
            <input
              id="byok-endpoint"
              type="url"
              value={byokConfig.endpoint}
              onChange={(e) => onSaveByok({ ...byokConfig, endpoint: e.target.value })}
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-mono text-ink"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="byok-key" className="block text-xs font-medium text-ink-muted">
              Your personal API key (restrict key permissions on provider console)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="byok-key"
                type="password"
                autoComplete="off"
                value={byokConfig.apiKey}
                onChange={(e) => onSaveByok({ ...byokConfig, apiKey: e.target.value })}
                placeholder="Stored in browser session only"
                className="flex-1 min-w-[200px] rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-mono text-ink"
              />
              <button
                type="button"
                onClick={() => {
                  onClearByok();
                  onNotify('Cleared BYOK key from browser storage.');
                }}
                className="rounded-lg border border-line px-3.5 py-2 text-xs font-medium text-ink-muted hover:text-danger cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                Wipe Key
              </button>
            </div>
          </div>
        </div>
        )}
      </section>

      {/* Local Storage & Wipe */}
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">Local Device Storage</h2>
            <p className="text-xs text-ink-muted tabular-nums mt-0.5">
              Used: {formatBytes(storageInfo.usageBytes)}
              {storageInfo.quotaBytes > 0 ? ` of ${formatBytes(storageInfo.quotaBytes)}` : ''} ·{' '}
              {storageInfo.persisted ? 'Persistent storage granted' : 'Standard browser quota'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRequestPersist()}
            className="rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[38px]"
          >
            Request Persistent Storage
          </button>
        </div>

        <div className="border-t border-line pt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-muted">
            Local data is unencrypted at the app layer and relies on your device lock screen.
          </p>
          {!confirmWipe ? (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="rounded-lg border border-danger/40 px-3.5 py-2 text-xs font-medium text-danger hover:bg-danger-soft/60 cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              Wipe All Local Data
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onWipeAllData();
                  setConfirmWipe(false);
                }}
                className="rounded-lg bg-danger px-3.5 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                Confirm Permanent Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="rounded-lg border border-line px-3 py-2 text-xs text-ink-muted cursor-pointer min-h-[38px]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Collapsible Savings Estimator & Device Readiness */}
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <button
          type="button"
          onClick={() => setShowDiagnostics((v) => !v)}
          aria-expanded={showDiagnostics}
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div>
            <h2 className="text-base font-semibold text-ink">
              Savings Estimator &amp; Device Readiness
            </h2>
            <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
              {realMeetings.length} saved meeting{realMeetings.length === 1 ? '' : 's'} ·{' '}
              {formatDuration(totalSec)} indexed · {caps.tierLabel}
            </p>
          </div>
          {showDiagnostics ? (
            <ChevronUp className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
          )}
        </button>

        {showDiagnostics && (
          <div className="border-t border-line pt-5 space-y-6">
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="slider-hours" className="font-medium text-ink">
                      Hours / month
                    </label>
                    <span className="font-mono tabular-nums text-brand">{hoursPerMonth}h</span>
                  </div>
                  <input
                    id="slider-hours"
                    type="range"
                    min={2}
                    max={120}
                    value={hoursPerMonth}
                    onChange={(e) => setHoursPerMonth(Number(e.target.value))}
                    className="w-full accent-brand cursor-pointer"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="slider-seats" className="font-medium text-ink">
                      Team seats
                    </label>
                    <span className="font-mono tabular-nums text-brand">{seats}</span>
                  </div>
                  <input
                    id="slider-seats"
                    type="range"
                    min={1}
                    max={30}
                    value={seats}
                    onChange={(e) => setSeats(Number(e.target.value))}
                    className="w-full accent-brand cursor-pointer"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="slider-local" className="font-medium text-ink">
                      Local routing share
                    </label>
                    <span className="font-mono tabular-nums text-brand">{localSharePct}%</span>
                  </div>
                  <input
                    id="slider-local"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={localSharePct}
                    onChange={(e) => setLocalSharePct(Number(e.target.value))}
                    className="w-full accent-brand cursor-pointer"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-line text-xs font-medium text-ink-muted">
                      <th className="py-2 pr-3">Platform</th>
                      <th className="py-2 px-3 text-right">Monthly Est.</th>
                      <th className="py-2 pl-3 text-right">Annual Est.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    <tr>
                      <td className="py-2.5 pr-3 text-ink">Fireflies.ai Pro ({seats} seats)</td>
                      <td className="py-2.5 px-3 text-right font-mono text-ink-secondary">{formatInr(savings.firefliesMonthlyInr)}</td>
                      <td className="py-2.5 pl-3 text-right font-mono text-ink-secondary">{formatInr(savings.firefliesMonthlyInr * 12)}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-ink">Otter.ai Pro ({seats} seats)</td>
                      <td className="py-2.5 px-3 text-right font-mono text-ink-secondary">{formatInr(savings.otterMonthlyInr)}</td>
                      <td className="py-2.5 pl-3 text-right font-mono text-ink-secondary">{formatInr(savings.otterMonthlyInr * 12)}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-ink">Sarvam API w/ Diarization ({hoursPerMonth}h)</td>
                      <td className="py-2.5 px-3 text-right font-mono text-ink-secondary">{formatInr(savings.sarvamMonthlyInr)}</td>
                      <td className="py-2.5 pl-3 text-right font-mono text-ink-secondary">{formatInr(savings.sarvamMonthlyInr * 12)}</td>
                    </tr>
                    <tr className="bg-brand-soft/60">
                      <td className="py-2.5 pr-3 pl-2 font-semibold text-brand">
                        Nād.local Hybrid ({localSharePct}% local)
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-brand">{formatInr(savings.m3MonthlyInr)}</td>
                      <td className="py-2.5 pl-3 pr-2 text-right font-mono font-semibold text-brand">{formatInr(savings.m3MonthlyInr * 12)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-ink-secondary">
                Estimated annual savings vs. Fireflies.ai:{' '}
                <strong className="font-semibold text-brand tabular-nums">
                  {formatInr(savings.annualSavingsVsFirefliesInr)}
                </strong>{' '}
                · vs. Otter.ai:{' '}
                <strong className="font-semibold text-brand tabular-nums">
                  {formatInr(savings.annualSavingsVsOtterInr)}
                </strong>
              </p>
            </div>

            <div className="border-t border-line pt-4 space-y-2">
              <p className="text-xs font-medium text-ink">Browser &amp; Device Check ({caps.userAgentSummary})</p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 text-xs">
                {[
                  ['Recording', caps.hasMediaRecorder ? 'Supported' : 'Missing', caps.hasMediaRecorder],
                  ['Live Dictation', caps.hasSpeechRecognition ? 'Available' : 'Unavailable', caps.hasSpeechRecognition],
                  ['Wake Lock', caps.hasWakeLock ? 'Supported' : 'Unavailable', caps.hasWakeLock],
                  ['Offline Storage', caps.hasOPFS ? 'Full' : 'Standard', caps.hasOPFS],
                  ['Native Share', caps.hasNativeShareFiles ? 'Supported' : 'Copy Fallback', caps.hasNativeShareFiles],
                  ['Recommended Audio', caps.recommendedMimeType, true],
                ].map(([label, value, ok]) => (
                  <div key={String(label)} className="border-b border-line pb-1.5">
                    <span className="block text-ink-muted">{label}</span>
                    <span className={`font-medium ${ok ? 'text-ink' : 'text-warn'}`}>{value}</span>
                  </div>
                ))}
              </div>
              {caps.isIOS && (
                <p className="text-xs text-warn bg-warn-soft/60 rounded-lg p-3">
                  iOS Safari detected: Install Nād.local via Share → Add to Home Screen to prevent 7-day storage cleanup.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Honest Limitations & Open-Source Notice */}
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-3 text-sm text-ink-secondary leading-relaxed">
        <h2 className="text-base font-semibold text-ink">About Nād.local &amp; Open-Source Architecture</h2>
        <p>
          <strong>How it runs today:</strong> Nād.local uses browser-native speech recognition,
          deterministic multilingual NLP (glossary normalization, business action-word highlighting,
          and rule-based decision/amount/date extraction), manual speaker diarization, and an
          optional Bring-Your-Own-Key (BYOK) LLM adapter for code-switched Hinglish/Gujlish calls.
          Audio files and transcripts stay strictly inside your browser.
        </p>
        <p>
          <strong>Known limitations:</strong> Browser tabs pause microphone capture if the screen is
          locked or a phone call arrives. Canvas-rendered Hindi/Gujarati PDFs preserve exact script
          shaping but are non-selectable images (use <span className="font-mono">.md</span> or{' '}
          <span className="font-mono">.txt</span> for copyable text). Direct browser calls to Google
          Chat and Zoho Cliq webhooks are blocked by CORS—use the formatted copy cards or deploy{' '}
          <span className="font-mono">/extras/webhook-relay.js</span>.
        </p>
        <p className="text-xs text-ink-muted">License: GPL-3.0-or-later</p>
      </section>
    </div>
  );
};
