import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Edit3,
  Flag,
  Merge,
  Play,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  ByokConfig,
  GlossaryEntry,
  MeetingRecord,
  MeetingTab,
  SpeakerProfile,
  TranscriptSegment,
} from '../types';
import type { UiStrings } from '../i18n/labels';
import {
  applyGlossary,
  formatDuration,
  formatTimestamp,
  mergeSpeakers,
  refreshSummaryPreservingTasks,
  renameSpeaker,
} from '../utils/minutes';
import { extractKeywordSummary } from '../utils/highlights';
import { loadAudioBlob } from '../utils/storage-db';
import { enhanceSummaryWithByok } from '../utils/engines';
import { HighlightedText } from './HighlightedText';
import { SharePdfPanel } from './SharePdfPanel';

interface MeetingDetailProps {
  meeting: MeetingRecord;
  glossary: GlossaryEntry[];
  byokConfig: ByokConfig;
  strings: UiStrings;
  onUpdateMeeting: (updated: MeetingRecord) => Promise<void>;
  onDeleteMeeting: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

function parseTimestampInput(raw: string, fallbackSec: number): number {
  const cleaned = raw.trim();
  if (!cleaned) return fallbackSec;
  const parts = cleaned.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return fallbackSec;
  if (parts.length === 1) return Math.floor(parts[0]);
  if (parts.length === 2) return Math.floor(parts[0] * 60 + parts[1]);
  if (parts.length === 3) return Math.floor(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  return fallbackSec;
}

function findSafeSplitIndex(text: string, preferredIndex: number | null): number {
  const trimmed = text.trim();
  if (trimmed.length < 4) return -1;
  if (preferredIndex !== null && preferredIndex > 1 && preferredIndex < text.length - 1) {
    return preferredIndex;
  }
  const mid = Math.floor(text.length / 2);
  const after = text.indexOf(' ', mid);
  const before = text.lastIndexOf(' ', mid);
  if (before > 2 && mid - before <= 18) return before;
  if (after > 2 && after < text.length - 2) return after;
  return mid;
}

export const MeetingDetail: React.FC<MeetingDetailProps> = ({
  meeting,
  glossary,
  byokConfig,
  strings,
  onUpdateMeeting,
  onDeleteMeeting,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<MeetingTab>('transcript');
  const [showSpeakerEditor, setShowSpeakerEditor] = useState(false);
  const [editingSegId, setEditingSegId] = useState<string | null>(null);
  const [editingSegText, setEditingSegText] = useState('');
  const [newActionText, setNewActionText] = useState('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [speakerDrafts, setSpeakerDrafts] = useState<Record<string, string>>({});
  const [mergeSource, setMergeSource] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');
  const [newSpeakerName, setNewSpeakerName] = useState('');
  const [newSpeakerRole, setNewSpeakerRole] = useState('');
  const [newTurnSpeakerId, setNewTurnSpeakerId] = useState('');
  const [newTurnTime, setNewTurnTime] = useState('');
  const [newTurnText, setNewTurnText] = useState('');
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [byokError, setByokError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const newSpeakerInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const map: Record<string, string> = {};
    meeting.speakers.forEach((s) => {
      map[s.id] = s.label;
    });
    setSpeakerDrafts(map);
    if (meeting.speakers.length >= 2) {
      setMergeSource((prev) =>
        meeting.speakers.some((s) => s.id === prev) ? prev : meeting.speakers[1].id
      );
      setMergeTarget((prev) =>
        meeting.speakers.some((s) => s.id === prev) ? prev : meeting.speakers[0].id
      );
    } else {
      setMergeSource('');
      setMergeTarget('');
    }
    if (meeting.speakers.length > 0) {
      setNewTurnSpeakerId((prev) =>
        meeting.speakers.some((s) => s.id === prev) ? prev : meeting.speakers[0].id
      );
    }
    setByokError(null);
  }, [meeting.id, meeting.speakers]);

  useEffect(() => {
    setEditingSegId(null);
    setShowSpeakerEditor(false);
    setNewTurnText('');
    setNewTurnTime('');
    setNewActionText('');
  }, [meeting.id]);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    if (meeting.hasAudioBlob) {
      void loadAudioBlob(meeting.id).then((blob) => {
        if (!cancelled && blob) {
          url = URL.createObjectURL(blob);
          setAudioUrl(url);
        } else if (!cancelled) {
          setAudioUrl(null);
        }
      });
    } else {
      setAudioUrl(null);
    }
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [meeting.id, meeting.hasAudioBlob]);

  const speakerMap = useMemo(
    () => new Map(meeting.speakers.map((s) => [s.id, s])),
    [meeting.speakers]
  );

  const keywordSummary = useMemo(
    () => extractKeywordSummary(meeting.segments),
    [meeting.segments]
  );

  const markEdited = (updated: MeetingRecord): MeetingRecord => ({
    ...updated,
    lastEditedAt: new Date().toISOString(),
    reviewedAt: undefined,
  });

  const handleMarkReviewed = async () => {
    await onUpdateMeeting({
      ...meeting,
      reviewedAt: new Date().toISOString(),
    });
  };

  const seekTo = (timeSec: number) => {
    if (audioRef.current && audioUrl) {
      audioRef.current.currentTime = Math.max(0, timeSec);
      void audioRef.current.play().catch(() => undefined);
    } else {
      onNotify(`Timestamp ${formatTimestamp(timeSec)} selected (no audio file attached to this meeting).`);
    }
  };

  const focusNewSpeakerForm = () => {
    setShowSpeakerEditor(true);
    setTimeout(() => {
      newSpeakerInputRef.current?.focus();
    }, 60);
  };

  const handleAddSpeaker = async () => {
    const label = newSpeakerName.trim();
    if (!label) return;
    if (meeting.speakers.some((s) => s.label.trim().toLowerCase() === label.toLowerCase())) {
      onNotify(`Speaker "${label}" already exists. Pick a distinct name or role.`);
      return;
    }
    const role = newSpeakerRole.trim();
    const newSpk: SpeakerProfile = {
      id: `spk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      label,
      role: role || undefined,
    };
    const nextSpeakers = [...meeting.speakers, newSpk];
    await onUpdateMeeting(
      markEdited({
        ...meeting,
        speakers: nextSpeakers,
        summary: refreshSummaryPreservingTasks(meeting.summary, meeting.segments, nextSpeakers),
      })
    );
    setNewSpeakerName('');
    setNewSpeakerRole('');
    setNewTurnSpeakerId(newSpk.id);
    onNotify(`Added speaker "${label}". Reassign any transcript line from its dropdown.`);
  };

  const handleRenameSpeaker = async (speakerId: string) => {
    const nextLabel = (speakerDrafts[speakerId] || '').trim();
    if (!nextLabel) return;
    const nextSpeakers = renameSpeaker(meeting.speakers, speakerId, nextLabel);
    await onUpdateMeeting(
      markEdited({
        ...meeting,
        speakers: nextSpeakers,
        summary: refreshSummaryPreservingTasks(meeting.summary, meeting.segments, nextSpeakers),
      })
    );
    onNotify(`Renamed speaker to "${nextLabel}" across all lines.`);
  };

  const handleMergeSpeakers = async () => {
    if (!mergeSource || !mergeTarget || mergeSource === mergeTarget) return;
    const merged = mergeSpeakers(meeting.speakers, meeting.segments, mergeSource, mergeTarget);
    await onUpdateMeeting(
      markEdited({
        ...meeting,
        speakers: merged.speakers,
        segments: merged.segments,
        summary: refreshSummaryPreservingTasks(meeting.summary, merged.segments, merged.speakers),
      })
    );
    onNotify('Merged speaker turns.');
  };

  const handleReassignSegmentSpeaker = async (segId: string, nextSpeakerId: string) => {
    if (nextSpeakerId === '__new__') {
      focusNewSpeakerForm();
      return;
    }
    const nextSegments = meeting.segments.map((s) =>
      s.id === segId ? { ...s, speakerId: nextSpeakerId } : s
    );
    const spkLabel = speakerMap.get(nextSpeakerId)?.label || 'Speaker';
    await onUpdateMeeting(
      markEdited({
        ...meeting,
        segments: nextSegments,
        summary: refreshSummaryPreservingTasks(meeting.summary, nextSegments, meeting.speakers),
      })
    );
    onNotify(`Assigned turn to ${spkLabel}.`);
  };

  const handleToggleFlag = async (segId: string) => {
    const nextSegments = meeting.segments.map((s) =>
      s.id === segId ? { ...s, flagged: !s.flagged } : s
    );
    await onUpdateMeeting(
      markEdited({
        ...meeting,
        segments: nextSegments,
        summary: refreshSummaryPreservingTasks(meeting.summary, nextSegments, meeting.speakers),
      })
    );
  };

  const handleSaveSegEdit = async (segId: string) => {
    const cleaned = applyGlossary(editingSegText.trim(), glossary);
    if (!cleaned) return;
    const nextSegments = meeting.segments.map((s) =>
      s.id === segId ? { ...s, text: cleaned } : s
    );
    await onUpdateMeeting(
      markEdited({
        ...meeting,
        segments: nextSegments,
        summary: refreshSummaryPreservingTasks(meeting.summary, nextSegments, meeting.speakers),
      })
    );
    setEditingSegId(null);
    onNotify('Updated transcript line and refreshed summary. Review before sharing.');
  };

  const handleSplitSegment = async (seg: TranscriptSegment) => {
    const preferred =
      editTextareaRef.current &&
      typeof editTextareaRef.current.selectionStart === 'number'
        ? editTextareaRef.current.selectionStart
        : null;
    const splitAt = findSafeSplitIndex(editingSegText, preferred);
    if (splitAt <= 0) {
      onNotify('Add more text or place cursor inside the sentence to split this turn.');
      return;
    }
    const firstText = editingSegText.slice(0, splitAt).trim();
    const secondText = editingSegText.slice(splitAt).trim();
    if (!firstText || !secondText) {
      onNotify('Place the cursor between words to split into two turns.');
      return;
    }

    const totalLen = firstText.length + secondText.length;
    const duration = Math.max(2, seg.endSec - seg.startSec);
    const midTime = Math.round(seg.startSec + (duration * firstText.length) / Math.max(1, totalLen));

    const curIdx = meeting.speakers.findIndex((s) => s.id === seg.speakerId);
    const nextSpeakerId =
      meeting.speakers.length > 1
        ? meeting.speakers[(curIdx + 1) % meeting.speakers.length].id
        : seg.speakerId;

    const firstSeg: TranscriptSegment = {
      ...seg,
      endSec: Math.max(seg.startSec + 1, midTime),
      text: applyGlossary(firstText, glossary),
    };
    const secondSeg: TranscriptSegment = {
      id: `seg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      speakerId: nextSpeakerId,
      startSec: Math.max(seg.startSec + 1, midTime),
      endSec: Math.max(seg.startSec + 2, seg.endSec),
      text: applyGlossary(secondText, glossary),
    };

    const idx = meeting.segments.findIndex((s) => s.id === seg.id);
    const nextSegments = [
      ...meeting.segments.slice(0, idx),
      firstSeg,
      secondSeg,
      ...meeting.segments.slice(idx + 1),
    ];

    await onUpdateMeeting(
      markEdited({
        ...meeting,
        segments: nextSegments,
        summary: refreshSummaryPreservingTasks(meeting.summary, nextSegments, meeting.speakers),
      })
    );
    setEditingSegId(null);
    const assignedName = speakerMap.get(nextSpeakerId)?.label || 'next speaker';
    onNotify(`Split turn into two and assigned the second part to ${assignedName}.`);
  };

  const handleDeleteSegment = async (segId: string) => {
    const nextSegments = meeting.segments.filter((s) => s.id !== segId);
    await onUpdateMeeting(
      markEdited({
        ...meeting,
        segments: nextSegments,
        summary: refreshSummaryPreservingTasks(meeting.summary, nextSegments, meeting.speakers),
      })
    );
    setEditingSegId(null);
    onNotify('Removed transcript turn.');
  };

  const handleAddManualTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = applyGlossary(newTurnText.trim(), glossary);
    if (!cleaned) return;

    const lastEnd =
      meeting.segments.length > 0
        ? meeting.segments[meeting.segments.length - 1].endSec
        : 0;
    const startSec = parseTimestampInput(newTurnTime, lastEnd + 5);
    const endSec = startSec + 15;
    const fallbackSpeakerId = meeting.speakers[0]?.id || `spk-${Date.now()}`;
    const targetSpeakerId = newTurnSpeakerId || fallbackSpeakerId;

    const nextSpeakers =
      meeting.speakers.length > 0
        ? meeting.speakers
        : [{ id: targetSpeakerId, label: 'Speaker 1' }];

    const newSeg: TranscriptSegment = {
      id: `seg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      speakerId: targetSpeakerId,
      startSec,
      endSec,
      text: cleaned,
    };

    const nextSegments = [...meeting.segments, newSeg].sort((a, b) => a.startSec - b.startSec);
    const nextDuration = Math.max(meeting.durationSec, endSec);

    await onUpdateMeeting(
      markEdited({
        ...meeting,
        speakers: nextSpeakers,
        segments: nextSegments,
        durationSec: nextDuration,
        summary: refreshSummaryPreservingTasks(meeting.summary, nextSegments, nextSpeakers),
      })
    );
    setNewTurnText('');
    setNewTurnTime('');
    onNotify('Added manual transcript turn.');
  };

  const handleReapplyGlossary = async () => {
    const nextSegments = meeting.segments.map((s) => ({
      ...s,
      text: applyGlossary(s.text, glossary),
    }));
    await onUpdateMeeting(
      markEdited({
        ...meeting,
        segments: nextSegments,
        summary: refreshSummaryPreservingTasks(meeting.summary, nextSegments, meeting.speakers),
      })
    );
    onNotify('Applied custom MSME glossary across transcript.');
  };

  const handleToggleAction = async (actionId: string) => {
    const nextItems = meeting.summary.actionItems.map((item) =>
      item.id === actionId ? { ...item, done: !item.done } : item
    );
    await onUpdateMeeting(
      markEdited({
        ...meeting,
        summary: { ...meeting.summary, actionItems: nextItems },
      })
    );
  };

  const handleAddAction = async () => {
    const text = newActionText.trim();
    if (!text) return;
    const nextItems = [
      ...meeting.summary.actionItems,
      { id: `act-manual-${Date.now()}`, text, done: false },
    ];
    await onUpdateMeeting(
      markEdited({
        ...meeting,
        summary: { ...meeting.summary, actionItems: nextItems },
      })
    );
    setNewActionText('');
  };

  const handleByokEnhance = async () => {
    setByokError(null);
    setIsEnhancing(true);
    try {
      const enhanced = await enhanceSummaryWithByok(
        byokConfig,
        meeting.segments,
        meeting.speakers,
        meeting.language
      );
      await onUpdateMeeting(
        markEdited({
          ...meeting,
          privacyMode: 'byok-cloud',
          summary: enhanced,
        })
      );
      onNotify('Summary refined using your BYOK provider. Review before sharing.');
    } catch (err) {
      setByokError((err as Error)?.message || 'BYOK enhancement failed.');
    } finally {
      setIsEnhancing(false);
    }
  };

  const dateText = new Date(meeting.createdAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div className="space-y-6">
      {/* Header & Metadata */}
      <div className="space-y-3 border-b border-line pb-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <input
              type="text"
              aria-label="Meeting title"
              value={meeting.title}
              onChange={(e) =>
                void onUpdateMeeting(markEdited({ ...meeting, title: e.target.value }))
              }
              className="w-full bg-transparent text-lg sm:text-3xl font-bold tracking-tight text-ink border-none p-0 text-ellipsis focus:outline-none focus:ring-0"
            />
            <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-2.5 gap-y-1 text-xs sm:text-sm text-ink-muted tabular-nums">
              <span>{dateText}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>{formatDuration(meeting.durationSec)}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>{meeting.language.toUpperCase()}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>
                {meeting.speakers.length} speaker{meeting.speakers.length === 1 ? '' : 's'}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className={meeting.privacyMode === 'local' ? 'text-brand font-medium' : 'text-warn font-medium'}>
                {meeting.privacyMode === 'local' ? strings.localOnlyBadge : strings.cloudByokBadge}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              {meeting.reviewedAt ? (
                <span className="inline-flex items-center gap-1 text-brand font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Reviewed
                </span>
              ) : (
                <span className="text-warn font-medium">Review before sharing</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void onDeleteMeeting(meeting.id)}
            aria-label={`Delete meeting ${meeting.title}`}
            className="self-start inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink-muted hover:text-danger hover:border-danger/40 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[38px]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </button>
        </div>

        {/* Click-to-seek audio player when recording/import audio exists */}
        {audioUrl && (
          <div className="pt-2">
            <audio
              ref={audioRef}
              controls
              src={audioUrl}
              className="w-full h-10"
              aria-label="Meeting audio playback"
            />
          </div>
        )}
      </div>

      {/* View tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Meeting view"
          className="flex w-full sm:w-auto sm:inline-flex rounded-lg bg-surface-subtle p-1 border border-line"
        >
          {(
            [
              { id: 'transcript', label: strings.tabTranscript },
              { id: 'summary', label: strings.tabSummary },
              { id: 'share', label: strings.tabShare },
            ] as Array<{ id: MeetingTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              className={`flex-1 sm:flex-initial text-center px-2 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                activeTab === t.id ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'transcript' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSpeakerEditor((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Manage Speakers
            </button>
            <button
              type="button"
              onClick={handleReapplyGlossary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              Apply Glossary
            </button>
          </div>
        )}
      </div>

      {/* TRANSCRIPT TAB */}
      {activeTab === 'transcript' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted px-0.5">
            <span>
              Bold highlights:{' '}
              <strong className="font-semibold text-ink">cost</strong> ·{' '}
              <strong className="font-semibold text-ink">decision</strong> ·{' '}
              <strong className="font-semibold text-ink">finance</strong> ·{' '}
              <strong className="font-semibold text-ink">accounts</strong> ·{' '}
              <strong className="font-semibold text-ink">sales</strong> ·{' '}
              <strong className="font-semibold text-ink">stock</strong> ·{' '}
              <strong className="font-semibold text-ink underline decoration-warn/70 decoration-2 underline-offset-2">
                critical
              </strong>{' '}
              ·{' '}
              <strong className="font-semibold text-ink underline decoration-warn/70 decoration-2 underline-offset-2">
                escalate
              </strong>
            </span>
            <span>Change any line&apos;s speaker directly below</span>
          </div>

          {showSpeakerEditor && (
            <section className="rounded-xl border border-line bg-surface p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">Post-Meeting Speaker Manager</h3>
                <span className="text-xs text-ink-muted">
                  Add, rename, or merge speakers across all lines &amp; exports
                </span>
              </div>

              {/* Rename existing speakers */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {meeting.speakers.map((spk) => (
                  <div key={spk.id} className="flex items-center gap-2">
                    <label htmlFor={`spk-${spk.id}`} className="sr-only">
                      Rename {spk.label}
                    </label>
                    <input
                      id={`spk-${spk.id}`}
                      type="text"
                      value={speakerDrafts[spk.id] ?? spk.label}
                      onChange={(e) =>
                        setSpeakerDrafts((prev) => ({ ...prev, [spk.id]: e.target.value }))
                      }
                      className="flex-1 min-w-0 rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-brand focus:bg-surface min-h-[40px]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRenameSpeaker(spk.id)}
                      className="rounded-lg bg-brand px-3 py-2 text-xs font-medium text-white hover:bg-brand-hover cursor-pointer whitespace-nowrap min-h-[40px]"
                    >
                      Save Name
                    </button>
                  </div>
                ))}
              </div>

              {/* Add new speaker */}
              <div className="border-t border-line pt-4 space-y-2">
                <p className="text-xs font-medium text-ink-secondary flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  Add New Speaker
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={newSpeakerInputRef}
                    type="text"
                    value={newSpeakerName}
                    onChange={(e) => setNewSpeakerName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddSpeaker();
                      }
                    }}
                    placeholder="Speaker name (e.g., Suresh Patel)"
                    aria-label="New speaker name"
                    className="flex-1 min-w-[180px] rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface min-h-[40px]"
                  />
                  <input
                    type="text"
                    value={newSpeakerRole}
                    onChange={(e) => setNewSpeakerRole(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddSpeaker();
                      }
                    }}
                    placeholder="Role (optional, e.g., Accounts)"
                    aria-label="New speaker role"
                    className="flex-1 min-w-[160px] rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface min-h-[40px]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddSpeaker()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[40px]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Speaker
                  </button>
                </div>
              </div>

              {/* Merge speakers */}
              {meeting.speakers.length >= 2 && (
                <div className="border-t border-line pt-4 flex flex-wrap items-center gap-2.5">
                  <Merge className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
                  <span className="text-xs text-ink-secondary">Merge</span>
                  <select
                    aria-label="Source speaker to merge"
                    value={mergeSource}
                    onChange={(e) => setMergeSource(e.target.value)}
                    className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink min-h-[38px]"
                  >
                    {meeting.speakers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs text-ink-secondary">into</span>
                  <select
                    aria-label="Target speaker to keep"
                    value={mergeTarget}
                    onChange={(e) => setMergeTarget(e.target.value)}
                    className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink min-h-[38px]"
                  >
                    {meeting.speakers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleMergeSpeakers()}
                    disabled={!mergeSource || !mergeTarget || mergeSource === mergeTarget}
                    className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle disabled:opacity-50 cursor-pointer min-h-[38px]"
                  >
                    Merge Turns
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Transcript Lines */}
          <div className="divide-y divide-line rounded-xl border border-line bg-surface">
            {meeting.segments.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-muted">
                No transcript turns recorded for this meeting yet. Add one below.
              </div>
            ) : (
              meeting.segments.map((seg) => {
                const spk = speakerMap.get(seg.speakerId);
                const isEditing = editingSegId === seg.id;
                return (
                  <article key={seg.id} className="p-4 sm:p-5 hover:bg-canvas/50 transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => seekTo(seg.startSec)}
                          title="Jump to timestamp"
                          className="inline-flex items-center gap-1 font-mono text-xs text-brand hover:underline tabular-nums cursor-pointer min-h-[32px]"
                        >
                          <Play className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {formatTimestamp(seg.startSec)}
                        </button>
                        <label htmlFor={`turn-spk-${seg.id}`} className="sr-only">
                          Assign speaker for {formatTimestamp(seg.startSec)}
                        </label>
                        <select
                          id={`turn-spk-${seg.id}`}
                          value={seg.speakerId}
                          onChange={(e) => void handleReassignSegmentSpeaker(seg.id, e.target.value)}
                          className="rounded-md border border-line bg-canvas px-2 py-1 text-xs sm:text-sm font-semibold text-ink hover:border-line-strong focus:border-brand focus:bg-surface cursor-pointer min-h-[32px]"
                        >
                          {meeting.speakers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                          <option value="__new__">+ New speaker...</option>
                        </select>
                        {spk?.role && (
                          <span className="text-xs text-ink-muted">{spk.role}</span>
                        )}
                        {seg.flagged && (
                          <span className="text-xs font-medium text-warn">Flagged</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleFlag(seg.id)}
                          aria-label={seg.flagged ? 'Unflag moment' : 'Flag moment'}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-surface-subtle hover:text-warn cursor-pointer"
                        >
                          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSegId(seg.id);
                            setEditingSegText(seg.text);
                          }}
                          aria-label="Edit transcript line"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="mt-2 space-y-2.5">
                        <textarea
                          ref={editTextareaRef}
                          rows={3}
                          value={editingSegText}
                          onChange={(e) => setEditingSegText(e.target.value)}
                          className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-brand focus:bg-surface"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void handleSaveSegEdit(seg.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover cursor-pointer min-h-[36px]"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSplitSegment(seg)}
                              title="Place cursor inside text to split turn at that spot"
                              className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer min-h-[36px]"
                            >
                              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                              Split Turn
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSegId(null)}
                              className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer min-h-[36px]"
                            >
                              Cancel
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSegment(seg.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-danger hover:border-danger/40 cursor-pointer min-h-[36px]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Delete Turn
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[15px] leading-relaxed text-ink-secondary">
                        <HighlightedText text={seg.text} />
                      </p>
                    )}
                  </article>
                );
              })
            )}
          </div>

          {/* Add Manual Turn */}
          <form
            onSubmit={(e) => void handleAddManualTurn(e)}
            className="rounded-xl border border-line bg-surface p-4 sm:p-5 space-y-3"
          >
            <p className="text-xs font-semibold text-ink">Add Manual Speaker Turn</p>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Speaker for new turn"
                value={newTurnSpeakerId}
                onChange={(e) => setNewTurnSpeakerId(e.target.value)}
                className="rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink min-h-[40px]"
              >
                {meeting.speakers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newTurnTime}
                onChange={(e) => setNewTurnTime(e.target.value)}
                placeholder="mm:ss (auto)"
                aria-label="Optional timestamp for new turn"
                className="w-32 rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-mono text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface min-h-[40px]"
              />
              <input
                type="text"
                value={newTurnText}
                onChange={(e) => setNewTurnText(e.target.value)}
                placeholder="Add missed quote, cost figure, or decision..."
                aria-label="Text for new transcript turn"
                className="flex-1 min-w-[200px] rounded-lg border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface min-h-[40px]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Turn
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUMMARY & ACTIONS TAB */}
      {activeTab === 'summary' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-ink">Executive Summary</h3>
                <p className="text-xs text-ink-muted">
                  Generated by{' '}
                  {meeting.summary.generatedBy === 'byok-llm'
                    ? 'your BYOK cloud provider'
                    : 'local deterministic rules (zero network)'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleByokEnhance}
                disabled={isEnhancing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                <Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                {isEnhancing ? 'Refining...' : 'Refine with BYOK'}
              </button>
            </div>
            <p className="text-[15px] leading-relaxed text-ink-secondary max-w-3xl">
              <HighlightedText text={meeting.summary.overview} />
            </p>
            {byokError && (
              <p role="alert" className="text-xs text-danger">
                {byokError}
              </p>
            )}
          </section>

          {/* Highlighted Business Action Terms */}
          <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-ink">Key Action Terms Highlighted</h3>
                <p className="text-xs text-ink-muted">
                  Automatically bolded across transcript, chat messages, and exported PDFs
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('share')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:text-brand-hover cursor-pointer whitespace-nowrap"
              >
                Review &amp; Share
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {keywordSummary.length === 0 ? (
              <p className="text-sm text-ink-muted">
                No tracked business action words detected yet (cost, decision making, finance, accounts, sales, stock, critical, escalate).
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {keywordSummary.map((item) => {
                  const urgent = item.category === 'critical' || item.category === 'escalate';
                  return (
                    <div
                      key={item.category}
                      className={`rounded-lg border px-3.5 py-2.5 space-y-1 ${
                        urgent ? 'border-warn/50 bg-warn/5' : 'border-line bg-canvas/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-ink">{item.label}</span>
                        <span className="text-xs font-mono text-ink-muted tabular-nums">
                          {item.count}×
                        </span>
                      </div>
                      <p className="text-xs text-ink-secondary leading-snug">
                        {item.terms.map((t, i) => (
                          <React.Fragment key={t}>
                            {i > 0 && ', '}
                            <strong className="font-semibold text-ink">{t}</strong>
                          </React.Fragment>
                        ))}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Decisions */}
            <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-3">
              <h3 className="text-base font-semibold text-ink">Key Decisions</h3>
              {meeting.summary.decisions.length === 0 ? (
                <p className="text-sm text-ink-muted">
                  No explicit decisions detected yet. Add words like &quot;agreed&quot;, &quot;finalized&quot;, &quot;तय हुआ&quot;, or &quot;નક્કી થયું&quot;.
                </p>
              ) : (
                <ul className="space-y-2.5 text-sm text-ink-secondary leading-relaxed">
                  {meeting.summary.decisions.map((decision, i) => (
                    <li key={i} className="pb-2.5 border-b border-line last:border-b-0 last:pb-0">
                      <HighlightedText text={decision} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Amounts & Dates */}
            <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-4">
              <h3 className="text-base font-semibold text-ink">Key Amounts &amp; Timelines</h3>
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-medium text-ink-muted mb-1">Currency / Figures</p>
                  <p className="text-sm font-mono text-ink tabular-nums">
                    {meeting.summary.amounts.length > 0
                      ? meeting.summary.amounts.join('  ·  ')
                      : 'None detected'}
                  </p>
                </div>
                <div className="border-t border-line pt-3">
                  <p className="text-xs font-medium text-ink-muted mb-1">Dates / Days Mentioned</p>
                  <p className="text-sm text-ink-secondary">
                    {meeting.summary.dates.length > 0
                      ? meeting.summary.dates.join('  ·  ')
                      : 'None detected'}
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Action Items */}
          <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-semibold text-ink">Action Items</h3>
            {meeting.summary.actionItems.length === 0 ? (
              <p className="text-sm text-ink-muted">No action items extracted yet. Add one below.</p>
            ) : (
              <ul className="divide-y divide-line">
                {meeting.summary.actionItems.map((item) => (
                  <li key={item.id} className="py-3 flex items-start gap-3">
                    <input
                      type="checkbox"
                      id={`act-${item.id}`}
                      checked={item.done}
                      onChange={() => void handleToggleAction(item.id)}
                      className="mt-1 h-4 w-4 accent-brand rounded shrink-0 cursor-pointer"
                    />
                    <label
                      htmlFor={`act-${item.id}`}
                      className="flex-1 min-w-0 cursor-pointer space-y-0.5"
                    >
                      <span
                        className={`block text-sm ${
                          item.done ? 'line-through text-ink-muted' : 'text-ink-secondary'
                        }`}
                      >
                        <HighlightedText text={item.text} />
                      </span>
                      {(item.owner || item.due) && (
                        <span className="block text-xs text-ink-muted">
                          {[item.owner, item.due ? `Due: ${item.due}` : ''].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </label>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap gap-2 pt-2 border-t border-line">
              <input
                type="text"
                value={newActionText}
                onChange={(e) => setNewActionText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAddAction();
                }}
                placeholder="Add follow-up action item..."
                aria-label="New action item"
                className="flex-1 min-w-[200px] rounded-lg border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface min-h-[40px]"
              />
              <button
                type="button"
                onClick={() => void handleAddAction()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Task
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SHARE & PDF TAB */}
      {activeTab === 'share' && (
        <SharePdfPanel
          meeting={meeting}
          onNotify={onNotify}
          onMarkReviewed={handleMarkReviewed}
          onNavigateTab={setActiveTab}
        />
      )}
    </div>
  );
};
