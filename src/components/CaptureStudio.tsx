import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileAudio,
  Flag,
  Mic,
  Square,
  Upload,
} from 'lucide-react';
import type {
  EngineId,
  GlossaryEntry,
  LanguageCode,
  MeetingBookmark,
  MeetingRecord,
} from '../types';
import type { UiStrings } from '../i18n/labels';
import { copyTextWithFallback } from '../utils/exporters';
import {
  applyGlossary,
  extractMeetingSummary,
  formatTimestamp,
  parseRawTranscriptToSegments,
} from '../utils/minutes';
import { fileExtensionForMime, getSupportedRecordingMimeType } from '../utils/audio-resampler';

interface CaptureStudioProps {
  glossary: GlossaryEntry[];
  strings: UiStrings;
  onCreateMeeting: (meeting: MeetingRecord, audioBlob?: Blob) => Promise<void>;
  onCancel?: () => void;
  showCancel?: boolean;
}

type CaptureTab = 'record' | 'import' | 'paste';

interface SpeechRecognitionResultEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    [index: number]: { transcript: string };
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  onstart: (() => void) | null;
  onresult: ((e: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionCtorLike {
  new (): SpeechRecognitionLike;
  available?: (opts: { langs: string[]; processLocally?: boolean }) => Promise<string>;
}

const LANG_OPTIONS: Array<{ code: LanguageCode; label: string; bcp47: string }> = [
  { code: 'en', label: 'English', bcp47: 'en-IN' },
  { code: 'hi', label: 'हिन्दी (Hindi)', bcp47: 'hi-IN' },
  { code: 'gu', label: 'ગુજરાતી (Gujarati)', bcp47: 'gu-IN' },
];

export const CaptureStudio: React.FC<CaptureStudioProps> = ({
  glossary,
  strings,
  onCreateMeeting,
  onCancel,
  showCancel = false,
}) => {
  const [tab, setTab] = useState<CaptureTab>('record');
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState<LanguageCode>('hi');
  const [useLiveSpeech, setUseLiveSpeech] = useState(true);
  const [engineId, setEngineId] = useState<EngineId>('web-speech');
  const [copiedConsent, setCopiedConsent] = useState(false);

  // Live recording state
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [bookmarks, setBookmarks] = useState<MeetingBookmark[]>([]);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [speechStatus, setSpeechStatus] = useState<'idle' | 'listening' | 'unavailable' | 'error'>('idle');
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Import audio state
  const [importedFile, setImportedFile] = useState<File | null>(null);
  const [importedDuration, setImportedDuration] = useState(0);
  const [importNotes, setImportNotes] = useState('');

  // Quick paste state
  const [pasteText, setPasteText] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeLockRef = useRef<{ release?: () => Promise<void> } | null>(null);
  const recordingFlagRef = useRef(false);
  const startTimeMsRef = useRef(0);
  const mimeTypeRef = useRef('audio/webm');
  const meterBarRef = useRef<HTMLDivElement | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const fatalSpeechErrorRef = useRef(false);
  const lastFinalChunkRef = useRef('');

  const releaseWakeLock = async () => {
    if (wakeLockRef.current?.release) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore already released
      }
    }
    wakeLockRef.current = null;
    setWakeLockActive(false);
  };

  const requestWakeLock = async () => {
    const navAny = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; addEventListener: (ev: string, fn: () => void) => void }> };
    };
    if (!navAny.wakeLock) return;
    try {
      const sentinel = await navAny.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener('release', () => setWakeLockActive(false));
    } catch {
      setWakeLockActive(false);
    }
  };

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && recordingFlagRef.current) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      recordingFlagRef.current = false;
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore if never started
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      void audioCtxRef.current?.close();
      void releaseWakeLock();
    };
  }, []);

  const stopTracksAndTimers = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (meterBarRef.current) {
      meterBarRef.current.style.transform = 'scaleX(0.02)';
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    void releaseWakeLock();
  };

  const startRecording = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Microphone recording is not supported in this browser. Try Import Audio or Paste Notes.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      setBookmarks([]);
      setLiveTranscript('');
      setInterimText('');
      setElapsedSec(0);
      setSpeechStatus('idle');
      setSpeechNotice(null);
      fatalSpeechErrorRef.current = false;
      lastFinalChunkRef.current = '';

      const mimeType = getSupportedRecordingMimeType();
      mimeTypeRef.current = mimeType || 'audio/webm';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(3000); // Chunk flush every 3s for crash safety
      recordingFlagRef.current = true;
      startTimeMsRef.current = Date.now();
      setIsRecording(true);
      void requestWakeLock();

      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.floor((Date.now() - startTimeMsRef.current) / 1000));
      }, 500);

      // Web Audio live level meter
      try {
        const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (!recordingFlagRef.current) return;
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) sum += data[i];
            const avg = sum / Math.max(1, data.length);
            const level = Math.min(1, Math.max(0.02, avg / 128));
            if (meterBarRef.current) {
              meterBarRef.current.style.transform = `scaleX(${level})`;
            }
            rafRef.current = window.requestAnimationFrame(tick);
          };
          tick();
        }
      } catch {
        // Non-fatal meter error
      }

      // Optional browser live SpeechRecognition
      if (useLiveSpeech && engineId === 'web-speech') {
        const winAny = window as Window & {
          SpeechRecognition?: SpeechRecognitionCtorLike;
          webkitSpeechRecognition?: SpeechRecognitionCtorLike;
        };
        const SpeechCtor = winAny.SpeechRecognition || winAny.webkitSpeechRecognition;
        if (!SpeechCtor) {
          setSpeechStatus('unavailable');
          setSpeechNotice(
            'Live dictation is not supported in this browser (use Chrome or Edge). Audio is still recording locally.'
          );
        } else {
          const bcp = LANG_OPTIONS.find((l) => l.code === language)?.bcp47 || 'en-IN';
          let localPackReady = false;
          if (typeof SpeechCtor.available === 'function') {
            try {
              const availability = await SpeechCtor.available({ langs: [bcp], processLocally: true });
              localPackReady = availability === 'available';
            } catch {
              localPackReady = false;
            }
          }

          const startRecognition = (useLocalOnly: boolean) => {
            if (!recordingFlagRef.current) return;
            try {
              const rec = new SpeechCtor();
              rec.lang = bcp;
              rec.continuous = true;
              rec.interimResults = true;
              if ('processLocally' in rec) {
                try {
                  rec.processLocally = useLocalOnly;
                } catch {
                  // Ignore if readonly/unsupported
                }
              }

              rec.onstart = () => {
                setSpeechStatus('listening');
                setSpeechNotice(
                  useLocalOnly
                    ? `Listening on-device (${bcp})...`
                    : `Listening via browser speech (${bcp})...`
                );
              };

              rec.onresult = (event) => {
                let finalChunk = '';
                let interim = '';
                for (let i = event.resultIndex; i < event.results.length; i++) {
                  const text = event.results[i][0]?.transcript || '';
                  if (event.results[i].isFinal) {
                    finalChunk += `${text.trim()} `;
                  } else {
                    interim += text;
                  }
                }
                const trimmedFinal = finalChunk.trim();
                if (trimmedFinal && trimmedFinal !== lastFinalChunkRef.current) {
                  lastFinalChunkRef.current = trimmedFinal;
                  const stamp = formatTimestamp(
                    Math.floor((Date.now() - startTimeMsRef.current) / 1000)
                  );
                  setLiveTranscript((prev) =>
                    prev
                      ? `${prev}\n[${stamp}] Speaker 1: ${trimmedFinal}`
                      : `[${stamp}] Speaker 1: ${trimmedFinal}`
                  );
                }
                setInterimText(interim);
              };

              rec.onerror = (ev) => {
                const code = ev?.error || '';
                if (code === 'no-speech' || code === 'aborted') {
                  return;
                }
                if (code === 'language-not-supported' && useLocalOnly) {
                  // Detach handlers on the failing instance before falling back
                  rec.onend = null;
                  rec.onerror = null;
                  try {
                    rec.stop();
                  } catch {
                    // Ignore
                  }
                  startRecognition(false);
                  return;
                }
                if (code === 'language-not-supported') {
                  fatalSpeechErrorRef.current = true;
                  setSpeechStatus('error');
                  setSpeechNotice(
                    `Live dictation is unavailable for ${bcp} in this browser. Try English or Paste Notes — audio is still recording.`
                  );
                  return;
                }
                if (code === 'not-allowed' || code === 'service-not-allowed') {
                  fatalSpeechErrorRef.current = true;
                  setSpeechStatus('error');
                  setSpeechNotice(
                    'Speech recognition was blocked by browser permissions or privacy settings. Audio is still recording locally.'
                  );
                  return;
                }
                if (code === 'audio-capture') {
                  fatalSpeechErrorRef.current = true;
                  setSpeechStatus('error');
                  setSpeechNotice(
                    'This browser could not share the microphone between recording and live dictation. Audio is still recording safely.'
                  );
                  return;
                }
                if (code === 'network') {
                  setSpeechStatus('error');
                  setSpeechNotice(
                    'Live dictation needs an internet connection on this browser. Audio is still recording locally.'
                  );
                  return;
                }
                setSpeechStatus('error');
                setSpeechNotice(
                  `Live dictation paused (${code || 'error'}). Audio is still recording locally.`
                );
              };

              rec.onend = () => {
                if (recordingFlagRef.current && !fatalSpeechErrorRef.current) {
                  if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
                  restartTimerRef.current = window.setTimeout(() => {
                    if (!recordingFlagRef.current || fatalSpeechErrorRef.current) return;
                    try {
                      rec.start();
                    } catch {
                      // Ignore rapid restart contention
                    }
                  }, 300);
                }
              };

              recognitionRef.current = rec;
              rec.start();
            } catch {
              if (useLocalOnly) {
                startRecognition(false);
              } else {
                fatalSpeechErrorRef.current = true;
                setSpeechStatus('error');
                setSpeechNotice(
                  'Could not start live dictation in this browser. Audio is still recording locally.'
                );
              }
            }
          };

          startRecognition(localPackReady);
        }
      }
    } catch (err) {
      setErrorMsg(
        (err as Error)?.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow mic access in your browser settings or use Import Audio / Paste Notes.'
          : 'Could not start microphone recording. Check your input device or try Import Audio.'
      );
      stopTracksAndTimers();
    }
  };

  const stopAndSaveRecording = async () => {
    if (!recordingFlagRef.current) return;
    recordingFlagRef.current = false;
    setIsRecording(false);
    setIsSaving(true);

    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    recognitionRef.current = null;
    setSpeechStatus('idle');
    setSpeechNotice(null);

    const recorder = mediaRecorderRef.current;
    const blob = await new Promise<Blob | null>((resolve) => {
      if (!recorder || recorder.state === 'inactive') {
        resolve(audioChunksRef.current.length > 0 ? new Blob(audioChunksRef.current, { type: mimeTypeRef.current }) : null);
        return;
      }
      recorder.onstop = () => {
        const finalBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || mimeTypeRef.current,
        });
        resolve(finalBlob.size > 0 ? finalBlob : null);
      };
      recorder.stop();
    });

    const finalDuration = Math.max(1, Math.floor((Date.now() - startTimeMsRef.current) / 1000));
    stopTracksAndTimers();

    const combinedRaw = [liveTranscript, interimText.trim() ? `Speaker 1: ${interimText.trim()}` : '']
      .filter(Boolean)
      .join('\n');
    const corrected = applyGlossary(
      combinedRaw ||
        `[00:00] Speaker 1: Audio recorded (${formatTimestamp(finalDuration)}). Edit this note or enable live dictation / BYOK to transcribe spoken words.`,
      glossary
    );
    const { speakers, segments } = parseRawTranscriptToSegments(corrected, finalDuration);

    // Tag segments closest to live bookmarks
    bookmarks.forEach((bm) => {
      const closest = segments.find((s) => bm.timeSec >= s.startSec && bm.timeSec <= s.endSec + 4);
      if (closest) closest.flagged = true;
    });

    const meetingTitle =
      title.trim() ||
      `Meeting · ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;

    const ext = fileExtensionForMime(mimeTypeRef.current);
    const record: MeetingRecord = {
      id: `mtg-${Date.now()}`,
      title: meetingTitle,
      createdAt: new Date().toISOString(),
      durationSec: finalDuration,
      language,
      privacyMode: 'local',
      engineUsed: engineId,
      source: 'recorded',
      audioMimeType: blob?.type || mimeTypeRef.current,
      audioFileName: `${meetingTitle.replace(/\s+/g, '-')}.${ext}`,
      hasAudioBlob: Boolean(blob),
      speakers,
      segments,
      bookmarks,
      summary: extractMeetingSummary(segments, speakers),
    };

    try {
      await onCreateMeeting(record, blob || undefined);
    } finally {
      setIsSaving(false);
    }
  };

  const handleFlagMoment = () => {
    const timeSec = elapsedSec;
    setBookmarks((prev) => [
      ...prev,
      { id: `bm-${Date.now()}`, timeSec, note: `Flagged at ${formatTimestamp(timeSec)}` },
    ]);
  };

  const handleAudioFileChange = (ev: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = ev.target.files?.[0];
    if (!file) return;
    setImportedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
    const probeUrl = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.src = probeUrl;
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration)) {
        setImportedDuration(Math.round(audio.duration));
      }
      URL.revokeObjectURL(probeUrl);
    };
    audio.onerror = () => URL.revokeObjectURL(probeUrl);
  };

  const handleCreateFromImport = async () => {
    setErrorMsg(null);
    if (!importedFile) {
      setErrorMsg('Select an audio file (.opus, .m4a, .mp3, .wav, .ogg, .webm) first.');
      return;
    }
    setIsSaving(true);
    try {
      const text = applyGlossary(
        importNotes.trim() ||
          `[00:00] Speaker 1: Imported audio file "${importedFile.name}". Play above using click-to-seek and add speaker lines manually, or use Paste Notes.`,
        glossary
      );
      const { speakers, segments } = parseRawTranscriptToSegments(text, importedDuration || 60);
      const record: MeetingRecord = {
        id: `mtg-${Date.now()}`,
        title: title.trim() || importedFile.name.replace(/\.[^.]+$/, ''),
        createdAt: new Date().toISOString(),
        durationSec: importedDuration || Math.max(10, segments[segments.length - 1]?.endSec || 60),
        language,
        privacyMode: 'local',
        engineUsed: engineId,
        source: 'imported',
        audioMimeType: importedFile.type || 'audio/mp4',
        audioFileName: importedFile.name,
        hasAudioBlob: true,
        speakers,
        segments,
        bookmarks: [],
        summary: extractMeetingSummary(segments, speakers),
      };
      await onCreateMeeting(record, importedFile);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateFromPaste = async () => {
    setErrorMsg(null);
    if (!pasteText.trim()) {
      setErrorMsg('Paste or type at least one line of meeting notes to generate minutes.');
      return;
    }
    setIsSaving(true);
    try {
      const cleaned = applyGlossary(pasteText.trim(), glossary);
      const { speakers, segments } = parseRawTranscriptToSegments(cleaned);
      const estDuration = Math.max(15, segments[segments.length - 1]?.endSec || 60);
      const record: MeetingRecord = {
        id: `mtg-${Date.now()}`,
        title:
          title.trim() ||
          `Notes · ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
        createdAt: new Date().toISOString(),
        durationSec: estDuration,
        language,
        privacyMode: 'local',
        engineUsed: 'web-speech',
        source: 'note',
        hasAudioBlob: false,
        speakers,
        segments,
        bookmarks: [],
        summary: extractMeetingSummary(segments, speakers),
      };
      await onCreateMeeting(record);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Capture Meeting Minutes
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Record in person, import a WhatsApp voice note, or paste raw notes — processed locally
            on your device by default.
          </p>
        </div>
        {showCancel && onCancel && !isRecording && (
          <button
            type="button"
            onClick={onCancel}
            className="text-sm font-medium text-ink-muted hover:text-ink cursor-pointer"
          >
            Back to meetings
          </button>
        )}
      </div>

      {/* Mode selector */}
      <div
        role="tablist"
        aria-label="Capture mode"
        className="inline-flex rounded-lg bg-surface-subtle p-1 border border-line"
      >
        {(
          [
            { id: 'record', label: 'Record Live' },
            { id: 'import', label: strings.importAudio },
            { id: 'paste', label: 'Paste Notes' },
          ] as Array<{ id: CaptureTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={tab === item.id}
            disabled={isRecording}
            onClick={() => {
              setErrorMsg(null);
              setTab(item.id);
            }}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
              tab === item.id
                ? 'bg-surface text-ink shadow-sm'
                : 'text-ink-muted hover:text-ink disabled:opacity-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Shared meeting title & language fields */}
      <div className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_200px]">
          <div className="space-y-1.5">
            <label htmlFor="meeting-title-input" className="block text-sm font-medium text-ink">
              Meeting title
            </label>
            <input
              id="meeting-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Weekly Sales Review or Vendor Pricing Call"
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="meeting-lang-select" className="block text-sm font-medium text-ink">
              Primary language
            </label>
            <select
              id="meeting-lang-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              disabled={isRecording}
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-brand focus:bg-surface"
            >
              {LANG_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* RECORD LIVE TAB */}
        {tab === 'record' && (
          <div className="space-y-5 border-t border-line pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 text-sm text-ink-secondary cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={useLiveSpeech}
                    onChange={(e) => {
                      setUseLiveSpeech(e.target.checked);
                      setEngineId('web-speech');
                    }}
                    disabled={isRecording}
                    className="h-4 w-4 accent-brand rounded"
                  />
                  Live browser dictation
                </label>
                {wakeLockActive && (
                  <span className="text-xs text-brand font-medium">Screen wake lock active</span>
                )}
              </div>
              <span className="text-xs text-ink-muted tabular-nums">
                {strings.localOnlyBadge} · Audio stays on device
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-xs text-ink-secondary">
              <span>{strings.consentReminder}</span>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextWithFallback(
                    'Taking private local meeting notes with Nād.local — nothing is uploaded.'
                  );
                  if (ok) {
                    setCopiedConsent(true);
                    setTimeout(() => setCopiedConsent(false), 2000);
                  }
                }}
                className="inline-flex items-center gap-1 font-medium text-brand hover:text-brand-hover cursor-pointer whitespace-nowrap"
              >
                {copiedConsent ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copiedConsent ? 'Notice copied' : 'Copy notice for chat'}
              </button>
            </div>

            {/* Recording controls & meter */}
            <div className="rounded-xl bg-surface-subtle p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2 flex-1">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-3xl font-semibold text-ink tabular-nums">
                    {formatTimestamp(elapsedSec)}
                  </span>
                  <span className="text-xs text-ink-muted">
                    {isRecording ? 'Recording chunked audio locally' : 'Ready to record'}
                  </span>
                </div>
                <div
                  aria-label="Microphone level meter"
                  className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-line"
                >
                  <div
                    ref={meterBarRef}
                    className="h-full bg-brand transition-transform duration-75 origin-left"
                    style={{ transform: 'scaleX(0.02)' }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {isRecording && (
                  <button
                    type="button"
                    onClick={handleFlagMoment}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-canvas cursor-pointer whitespace-nowrap min-h-[44px]"
                  >
                    <Flag className="h-4 w-4 text-warn" aria-hidden="true" />
                    {strings.flagMoment}
                    {bookmarks.length > 0 && (
                      <span className="font-mono text-xs text-ink-muted tabular-nums">
                        ({bookmarks.length})
                      </span>
                    )}
                  </button>
                )}

                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    disabled={isSaving}
                    className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-hover cursor-pointer whitespace-nowrap min-h-[44px]"
                  >
                    <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {strings.startRecording}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopAndSaveRecording}
                    disabled={isSaving}
                    className="inline-flex items-center gap-2 rounded-lg bg-danger px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 cursor-pointer whitespace-nowrap min-h-[44px]"
                  >
                    <Square className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {isSaving ? 'Saving...' : strings.stopRecording}
                  </button>
                )}
              </div>
            </div>

            {speechNotice && isRecording && (
              <p
                role="status"
                className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
                  speechStatus === 'listening'
                    ? 'bg-brand-soft text-brand'
                    : 'bg-warn-soft text-warn'
                }`}
              >
                {speechNotice}
              </p>
            )}

            {(liveTranscript || interimText) && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-ink-muted">Live draft transcript</p>
                <div className="max-h-40 overflow-y-auto subtle-scroll rounded-lg border border-line bg-canvas p-3 text-sm text-ink whitespace-pre-wrap">
                  {liveTranscript}
                  {interimText && <span className="text-ink-muted"> {interimText}</span>}
                </div>
              </div>
            )}

            <p className="text-xs text-ink-muted leading-relaxed">
              Note: Live dictation uses Chrome/Edge’s built-in Speech Recognition (on-device if the
              language pack is already installed, otherwise via the browser’s speech service requiring
              internet). Audio recordings always stay locally inside your browser. Keep the screen
              unlocked during long meetings.
            </p>
          </div>
        )}

        {/* IMPORT AUDIO TAB */}
        {tab === 'import' && (
          <div className="space-y-4 border-t border-line pt-5">
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-canvas px-6 py-8 text-center hover:border-brand transition-colors cursor-pointer">
              <FileAudio className="h-7 w-7 text-brand" aria-hidden="true" />
              <span className="text-sm font-medium text-ink">
                {importedFile ? importedFile.name : 'Choose audio or WhatsApp voice note'}
              </span>
              <span className="text-xs text-ink-muted">
                Supports .opus, .m4a, .mp3, .wav, .ogg, .webm — saved locally in IndexedDB
                {importedDuration > 0 ? ` · ${formatTimestamp(importedDuration)}` : ''}
              </span>
              <input
                type="file"
                accept="audio/*,.opus,.m4a,.mp3,.wav,.ogg,.webm"
                onChange={handleAudioFileChange}
                className="sr-only"
              />
            </label>

            <div className="space-y-1.5">
              <label htmlFor="import-notes" className="block text-sm font-medium text-ink">
                Optional speaker lines / transcript notes
              </label>
              <textarea
                id="import-notes"
                rows={4}
                value={importNotes}
                onChange={(e) => setImportNotes(e.target.value)}
                placeholder={'Ramesh: Order finalized at ₹45,000.\nPriya: I will send GST invoice tomorrow.'}
                className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCreateFromImport}
                disabled={isSaving || !importedFile}
                className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50 cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {isSaving ? 'Saving...' : 'Save Audio & Minutes'}
              </button>
            </div>
          </div>
        )}

        {/* PASTE NOTES TAB */}
        {tab === 'paste' && (
          <div className="space-y-4 border-t border-line pt-5">
            <div className="space-y-1.5">
              <label htmlFor="paste-transcript" className="block text-sm font-medium text-ink">
                Paste meeting transcript or rough notes
              </label>
              <textarea
                id="paste-transcript"
                rows={7}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={
                  'Ramesh: आज सूरत ऑर्डर ₹2,40,000 पर तय हुआ।\nPriya: I will send the GST invoice by Friday.\nMehta Ji: ડિલિવરી સોમવાર સુધી કન્ફર્મ કરજો.'
                }
                className="w-full rounded-lg border border-line bg-canvas px-3.5 py-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface leading-relaxed"
              />
              <p className="text-xs text-ink-muted">
                Tip: Prefix lines with <span className="font-mono">Name:</span> or{' '}
                <span className="font-mono">[01:20] Name:</span> to auto-split speakers and timestamps. Your MSME glossary runs automatically.
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCreateFromPaste}
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                {isSaving ? 'Processing...' : strings.generateMinutes}
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <p role="alert" className="text-sm text-danger">
            {errorMsg}
          </p>
        )}
      </div>
    </div>
  );
};
