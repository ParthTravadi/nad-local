import type {
  ActionItem,
  GlossaryEntry,
  MeetingSummary,
  SavingsEstimate,
  SpeakerProfile,
  TranscriptSegment,
} from '../types';

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  if (safe < 60) return `${safe}s`;
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function sanitizeFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 64);
  return cleaned || 'nad-local-minutes';
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Applies MSME custom glossary replacements safely across English, Hindi, and Gujarati.
 * Uses Unicode-aware boundaries only for pure ASCII words so Devanagari/Gujarati tokens match reliably.
 */
export function applyGlossary(text: string, glossary: GlossaryEntry[]): string {
  let output = text;
  for (const entry of glossary) {
    const wrong = entry.wrong.trim();
    const right = entry.right;
    if (!wrong) continue;
    const isAsciiWord = /^[A-Za-z0-9_.\s-]+$/.test(wrong);
    const pattern = isAsciiWord
      ? new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(wrong)}(?![A-Za-z0-9])`, 'gi')
      : new RegExp(escapeRegExp(wrong), 'g');
    output = output.replace(pattern, right);
  }
  return output;
}

/**
 * Parses pasted notes or raw speech chunks into speaker-diarized transcript turns.
 * Supports "[00:15] Speaker 1: ...", "Ramesh: ...", or plain sentences with turn grouping.
 */
export function parseRawTranscriptToSegments(
  rawText: string,
  durationHintSec = 0
): { speakers: SpeakerProfile[]; segments: TranscriptSegment[] } {
  const lines = rawText
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      speakers: [{ id: 'spk-1', label: 'Speaker 1' }],
      segments: [],
    };
  }

  const speakerMap = new Map<string, SpeakerProfile>();
  const ensureSpeaker = (label: string): string => {
    const normalized = label.trim() || 'Speaker 1';
    const key = normalized.toLowerCase();
    const existing = speakerMap.get(key);
    if (existing) return existing.id;
    const id = `spk-${speakerMap.size + 1}`;
    speakerMap.set(key, { id, label: normalized });
    return id;
  };

  const segments: TranscriptSegment[] = [];
  let cursor = 0;

  // Pattern matches optional [mm:ss] or (mm:ss), followed by "Name:"
  const linePattern = /^(?:\[?(\d{1,2}):(\d{2})(?::(\d{2}))?\]?\s*)?([^:]{1,36}):\s+(.+)$/;

  lines.forEach((line, index) => {
    const match = line.match(linePattern);
    let text = line;
    let startSec = cursor;
    let speakerLabel = `Speaker ${(index % 2) + 1}`;

    if (match) {
      const [, p1, p2, p3, rawLabel, rest] = match;
      const looksLikeUrl = /https?$/i.test(rawLabel.trim());
      if (!looksLikeUrl && rest.trim().length > 0) {
        if (p1 !== undefined && p2 !== undefined) {
          startSec =
            p3 !== undefined
              ? Number(p1) * 3600 + Number(p2) * 60 + Number(p3)
              : Number(p1) * 60 + Number(p2);
        }
        speakerLabel = rawLabel.trim();
        text = rest.trim();
      }
    } else if (lines.length === 1) {
      speakerLabel = 'Speaker 1';
    }

    const speakerId = ensureSpeaker(speakerLabel);
    const wordCount = Math.max(3, text.split(/\s+/).length);
    const estDuration = Math.max(4, Math.min(45, Math.round(wordCount * 0.45)));
    const endSec = startSec + estDuration;
    cursor = endSec + 1;

    segments.push({
      id: `seg-${index + 1}`,
      speakerId,
      startSec,
      endSec,
      text,
      flagged: false,
    });
  });

  if (durationHintSec > 0 && segments.length > 0 && segments[segments.length - 1].endSec > durationHintSec) {
    const totalEst = Math.max(1, segments[segments.length - 1].endSec);
    const scale = durationHintSec / totalEst;
    for (const seg of segments) {
      seg.startSec = Math.round(seg.startSec * scale);
      seg.endSec = Math.max(seg.startSec + 1, Math.round(seg.endSec * scale));
    }
  }

  return {
    speakers: Array.from(speakerMap.values()),
    segments,
  };
}

const ACTION_KEYWORDS = /\b(will|need to|needs to|must|should|action|follow up|follow-up|send|share|confirm|deliver|schedule|call|pay|invoice|dispatch|approve|prepare|check|finalize|review)\b|करना है|करेंगे|भेज|कॉल करें|भुगतान|तैयार|पुष्टि|શેર કર|મોકલ|કરવાનું|કરવું|ચૂકવણી|ચેક કર|ફાઇનલ|તૈયાર/i;
const DECISION_KEYWORDS = /\b(agreed|decided|approved|finalized|confirmed|deal|fixed at|locked|settled)\b|तय हुआ|मंजूर|फाइनल|सहमति|निर्णय|નક્કી થયું|મંજૂર|સંમત|નિર્ણય|ફાઇનલ થયું/i;
const AMOUNT_REGEX = /(?:₹\s?|Rs\.?\s?|INR\s?|USD\s?|\$)\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:lakh|lac|lakhs|cr|crore|k|million))?|\b\d+(?:\.\d+)?\s*(?:lakh|lac|lakhs|crore|લાખ|लाख|કરોડ|करोड़)\b/gi;
const DATE_REGEX = /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|tomorrow|today|next week|EOD|end of week|Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b(?:\s+\d{1,2}(?:st|nd|rd|th)?(?:(?::\d{2})?\s*(?:AM|PM)\b)?)?|\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b|कल|परसों|अगले हफ्ते|સોમવાર|મંગળવાર|બુધવાર|ગુરુવાર|શુક્રવાર|શનિવાર|રવિવાર|આવતીકાલે|આજે/gi;

export function extractMeetingSummary(
  segments: TranscriptSegment[],
  speakers: SpeakerProfile[]
): MeetingSummary {
  const speakerById = new Map(speakers.map((s) => [s.id, s.label]));
  const decisions: string[] = [];
  const actionItems: ActionItem[] = [];
  const amountSet = new Set<string>();
  const dateSet = new Set<string>();

  for (const seg of segments) {
    const speakerName = speakerById.get(seg.speakerId) || 'Speaker';
    const text = seg.text.trim();
    if (!text) continue;

    const amounts = text.match(AMOUNT_REGEX);
    if (amounts) {
      for (const a of amounts) amountSet.add(a.trim());
    }

    const dates = text.match(DATE_REGEX);
    if (dates) {
      for (const d of dates) dateSet.add(d.trim());
    }

    if (DECISION_KEYWORDS.test(text) && decisions.length < 6) {
      decisions.push(`${text} (${speakerName})`);
    }

    if ((ACTION_KEYWORDS.test(text) || seg.flagged) && actionItems.length < 8) {
      const dueMatch = text.match(DATE_REGEX);
      actionItems.push({
        id: `act-${actionItems.length + 1}`,
        text,
        owner: speakerName,
        due: dueMatch?.[0]?.trim(),
        done: false,
      });
    }
  }

  const totalTurns = segments.length;
  const uniqueSpeakers = new Set(segments.map((s) => s.speakerId)).size;
  const flaggedCount = segments.filter((s) => s.flagged).length;

  let overview = 'No transcript lines yet. Record or paste meeting notes to generate structured minutes.';
  if (totalTurns > 0) {
    const leadLine = segments[0].text.slice(0, 140);
    const tail = segments[0].text.length > 140 ? '…' : '';
    const bits = [
      `${totalTurns} transcript turn${totalTurns === 1 ? '' : 's'} across ${uniqueSpeakers} speaker${uniqueSpeakers === 1 ? '' : 's'}`,
    ];
    if (decisions.length > 0) bits.push(`${decisions.length} decision${decisions.length === 1 ? '' : 's'}`);
    if (actionItems.length > 0) bits.push(`${actionItems.length} action item${actionItems.length === 1 ? '' : 's'}`);
    if (flaggedCount > 0) bits.push(`${flaggedCount} flagged moment${flaggedCount === 1 ? '' : 's'}`);
    overview = `${bits.join(' · ')}. Opening context: "${leadLine}${tail}"`;
  }

  return {
    overview,
    decisions,
    actionItems,
    amounts: Array.from(amountSet).slice(0, 10),
    dates: Array.from(dateSet).slice(0, 10),
    generatedBy: 'local-rules',
  };
}

/**
 * Refreshes deterministic meeting summary fields after manual edits while
 * preserving completed checkboxes (`done`), manually added tasks (`act-manual-*`),
 * and any BYOK-refined overview text.
 */
export function refreshSummaryPreservingTasks(
  existing: MeetingSummary,
  segments: TranscriptSegment[],
  speakers: SpeakerProfile[]
): MeetingSummary {
  const fresh = extractMeetingSummary(segments, speakers);
  const doneByText = new Map<string, boolean>();
  const manualItems: ActionItem[] = [];

  for (const item of existing.actionItems) {
    doneByText.set(item.text.trim().toLowerCase(), item.done);
    if (item.id.startsWith('act-manual-')) {
      manualItems.push(item);
    }
  }

  const mergedAuto = fresh.actionItems.map((item) => ({
    ...item,
    done: doneByText.get(item.text.trim().toLowerCase()) ?? false,
  }));

  const existingAutoKeys = new Set(mergedAuto.map((i) => i.text.trim().toLowerCase()));
  const uniqueManual = manualItems.filter(
    (item) => !existingAutoKeys.has(item.text.trim().toLowerCase())
  );

  return {
    ...fresh,
    overview: existing.generatedBy === 'byok-llm' ? existing.overview : fresh.overview,
    generatedBy: existing.generatedBy,
    actionItems: [...mergedAuto, ...uniqueManual],
  };
}

export function renameSpeaker(
  speakers: SpeakerProfile[],
  speakerId: string,
  newLabel: string,
  newRole?: string
): SpeakerProfile[] {
  const trimmed = newLabel.trim();
  if (!trimmed) return speakers;
  return speakers.map((s) =>
    s.id === speakerId ? { ...s, label: trimmed, role: newRole !== undefined ? newRole.trim() || undefined : s.role } : s
  );
}

export function mergeSpeakers(
  speakers: SpeakerProfile[],
  segments: TranscriptSegment[],
  sourceSpeakerId: string,
  targetSpeakerId: string
): { speakers: SpeakerProfile[]; segments: TranscriptSegment[] } {
  if (sourceSpeakerId === targetSpeakerId) return { speakers, segments };
  const targetExists = speakers.some((s) => s.id === targetSpeakerId);
  if (!targetExists) return { speakers, segments };

  return {
    speakers: speakers.filter((s) => s.id !== sourceSpeakerId),
    segments: segments.map((seg) =>
      seg.speakerId === sourceSpeakerId ? { ...seg, speakerId: targetSpeakerId } : seg
    ),
  };
}

/**
 * Estimates monthly & annual savings vs. common proprietary SaaS & cloud API tiers (INR).
 * Assumptions are documented openly in Settings → Savings Estimator & Device Readiness.
 */
export function calculateSavings(
  hoursPerMonth: number,
  seats: number,
  localSharePct: number
): SavingsEstimate {
  const safeHours = Math.max(1, Math.min(500, hoursPerMonth));
  const safeSeats = Math.max(1, Math.min(100, seats));
  const safeLocalPct = Math.max(0, Math.min(100, localSharePct));
  const minutesPerMonth = safeHours * 60;

  // Indicative INR pricing benchmarks (public annual/monthly blended estimates at ~₹84/USD)
  const otterMonthlyInr = Math.round(safeSeats * 1420); // ~$16.99/mo Pro monthly list
  const firefliesMonthlyInr = Math.round(safeSeats * 1510); // ~$18/mo Pro monthly list
  const sarvamMonthlyInr = Math.round(minutesPerMonth * 0.59); // ~₹0.59/min with batch diarization

  // Nād.local local-first: ₹0 hosting; optional BYOK cloud only on non-local share
  const cloudShare = (100 - safeLocalPct) / 100;
  const m3MonthlyInr = Math.round(minutesPerMonth * cloudShare * 0.35);

  const annualSavingsVsFirefliesInr = Math.max(0, (firefliesMonthlyInr - m3MonthlyInr) * 12);
  const annualSavingsVsOtterInr = Math.max(0, (otterMonthlyInr - m3MonthlyInr) * 12);
  // Rough manual note-taking time saved (~15 min cleanup per 60 min meeting)
  const manualHoursSavedMonthly = Math.round(safeHours * 0.25 * 10) / 10;

  return {
    hoursPerMonth: safeHours,
    localSharePct: safeLocalPct,
    otterMonthlyInr,
    firefliesMonthlyInr,
    sarvamMonthlyInr,
    m3MonthlyInr,
    annualSavingsVsFirefliesInr,
    annualSavingsVsOtterInr,
    manualHoursSavedMonthly,
  };
}

export function generateStrongPassword(length = 12): string {
  const safeLen = Math.max(8, Math.min(32, length));
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const values = new Uint32Array(safeLen);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(values);
  } else {
    for (let i = 0; i < safeLen; i++) values[i] = Math.floor(Math.random() * 1_000_000);
  }
  return Array.from(values, (v) => chars[v % chars.length]).join('');
}

export function evaluatePasswordStrength(pw: string): 'Empty' | 'Weak' | 'Fair' | 'Strong' {
  if (!pw) return 'Empty';
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 2) return 'Weak';
  if (score <= 3) return 'Fair';
  return 'Strong';
}
