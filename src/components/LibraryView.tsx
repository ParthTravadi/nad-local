import React, { useMemo, useRef, useState } from 'react';
import { Download, Search, Trash2, Upload } from 'lucide-react';
import type { GlossaryEntry, LanguageCode, MeetingRecord } from '../types';
import type { UiStrings } from '../i18n/labels';
import { formatDuration } from '../utils/minutes';
import { triggerBlobDownload } from '../utils/exporters';
import { isValidBackupPayload } from '../utils/storage-db';

interface LibraryViewProps {
  meetings: MeetingRecord[];
  glossary: GlossaryEntry[];
  strings: UiStrings;
  onOpenMeeting: (id: string) => void;
  onDeleteMeeting: (id: string) => Promise<void>;
  onImportBackup: (meetings: MeetingRecord[], glossary?: GlossaryEntry[]) => Promise<void>;
  onClearSamples: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  meetings,
  glossary,
  strings,
  onOpenMeeting,
  onDeleteMeeting,
  onImportBackup,
  onClearSamples,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [langFilter, setLangFilter] = useState<'all' | LanguageCode>('all');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sampleCount = useMemo(() => meetings.filter((m) => m.isSample).length, [meetings]);
  const realCount = meetings.length - sampleCount;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return meetings.filter((m) => {
      if (langFilter !== 'all' && m.language !== langFilter) return false;
      if (flaggedOnly && !m.segments.some((s) => s.flagged)) return false;
      if (!q) return true;
      const haystack = [
        m.title,
        m.summary.overview,
        ...m.speakers.map((s) => s.label),
        ...m.summary.decisions,
        ...m.summary.actionItems.map((a) => a.text),
        ...m.summary.amounts,
        ...m.segments.map((s) => s.text),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [meetings, query, langFilter, flaggedOnly]);

  const handleExportBackup = () => {
    const payload = {
      app: 'Nād.local',
      version: 1,
      exportedAt: new Date().toISOString(),
      meetings,
      glossary,
    };
    triggerBlobDownload(
      JSON.stringify(payload, null, 2),
      `nad-local-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    onNotify(`Exported backup with ${meetings.length} meeting${meetings.length === 1 ? '' : 's'}.`);
  };

  const handleImportFile = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!isValidBackupPayload(parsed)) {
        onNotify('Invalid backup file. Choose a JSON backup exported from Nād.local.');
        return;
      }
      await onImportBackup(parsed.meetings, parsed.glossary);
      onNotify(`Restored ${parsed.meetings.length} meeting${parsed.meetings.length === 1 ? '' : 's'}.`);
    } catch {
      onNotify('Could not read backup JSON file.');
    } finally {
      ev.target.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">Meeting Library</h1>
          <p className="mt-1 text-sm text-ink-secondary tabular-nums">
            {realCount} saved meeting{realCount === 1 ? '' : 's'}
            {sampleCount > 0 ? ` · ${sampleCount} demo sample${sampleCount === 1 ? '' : 's'}` : ''} —
            search across transcripts, speakers, action items, and ₹ amounts locally.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {sampleCount > 0 && (
            <button
              type="button"
              onClick={() => void onClearSamples()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink-muted hover:text-danger hover:border-danger/40 cursor-pointer whitespace-nowrap min-h-[40px]"
            >
              Clear Samples
            </button>
          )}
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export Backup (.json)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Restore Backup
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={strings.searchPlaceholder}
            aria-label="Search meetings"
            className="w-full rounded-lg border border-line bg-surface pl-9 pr-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand"
          />
        </div>

        <div className="inline-flex rounded-lg bg-surface-subtle p-1 border border-line">
          {(['all', 'en', 'hi', 'gu'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLangFilter(code)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer uppercase min-h-[34px] ${
                langFilter === code ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {code === 'all' ? 'All' : code}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-ink-secondary cursor-pointer select-none">
          <input
            type="checkbox"
            checked={flaggedOnly}
            onChange={(e) => setFlaggedOnly(e.target.checked)}
            className="h-4 w-4 accent-brand rounded"
          />
          Flagged only
        </label>
      </div>

      {/* Results table / list */}
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-ink-muted">
            {meetings.length === 0
              ? strings.emptyMeetings
              : 'No meetings match your current search or language filter.'}
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line text-xs font-medium text-ink-muted">
                <th className="py-3 px-4">Meeting</th>
                <th className="py-3 px-4 hidden sm:table-cell">Language</th>
                <th className="py-3 px-4 hidden md:table-cell">Speakers</th>
                <th className="py-3 px-4 text-right tabular-nums">Duration</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((m) => (
                <tr key={m.id} className="hover:bg-canvas/70 transition-colors">
                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => onOpenMeeting(m.id)}
                      className="text-left group cursor-pointer"
                    >
                      <span className="block text-sm font-semibold text-ink group-hover:text-brand">
                        {m.title}
                      </span>
                      <span className="block text-xs text-ink-muted tabular-nums mt-0.5">
                        {new Date(m.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}{' '}
                        · {m.privacyMode === 'local' ? 'Local Only' : 'BYOK Cloud'}
                        {m.summary.amounts.length > 0 ? ` · ${m.summary.amounts[0]}` : ''}
                        {' · '}
                        <span className={m.reviewedAt ? 'text-brand font-medium' : 'text-warn font-medium'}>
                          {m.reviewedAt ? 'Reviewed' : 'Needs review'}
                        </span>
                      </span>
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-xs uppercase text-ink-secondary hidden sm:table-cell">
                    {m.language}
                  </td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary tabular-nums hidden md:table-cell">
                    {m.speakers.length}
                  </td>
                  <td className="py-3.5 px-4 text-sm font-mono text-ink-secondary text-right tabular-nums whitespace-nowrap">
                    {formatDuration(m.durationSec)}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenMeeting(m.id)}
                      className="mr-2 text-xs font-medium text-brand hover:underline cursor-pointer"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteMeeting(m.id)}
                      aria-label={`Delete ${m.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:text-danger hover:bg-danger-soft/50 align-middle cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
