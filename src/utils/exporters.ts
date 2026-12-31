import type { MeetingRecord } from '../types';
import { formatDuration, formatTimestamp } from './minutes';
import { applyBoldActionHighlights } from './highlights';

function speakerLabelMap(meeting: MeetingRecord): Map<string, string> {
  return new Map(meeting.speakers.map((s) => [s.id, s.role ? `${s.label} (${s.role})` : s.label]));
}

function formattedDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function toWhatsAppText(meeting: MeetingRecord): string {
  const speakers = speakerLabelMap(meeting);
  const lines: string[] = [
    `*${meeting.title}*`,
    `${formattedDate(meeting.createdAt)} · ${formatDuration(meeting.durationSec)} · ${meeting.language.toUpperCase()}`,
    '',
    '*Summary*',
    meeting.summary.overview,
  ];

  if (meeting.summary.decisions.length > 0) {
    lines.push('', '*Key Decisions*');
    for (const d of meeting.summary.decisions) lines.push(`• ${applyBoldActionHighlights(d, '*')}`);
  }

  if (meeting.summary.actionItems.length > 0) {
    lines.push('', '*Action Items*');
    for (const item of meeting.summary.actionItems) {
      const check = item.done ? '[Done]' : '[Pending]';
      const meta = [item.owner, item.due].filter(Boolean).join(', ');
      lines.push(`• ${check} ${applyBoldActionHighlights(item.text, '*')}${meta ? ` — _${meta}_` : ''}`);
    }
  }

  if (meeting.summary.amounts.length > 0) {
    lines.push('', `*Amounts Mentioned:* ${meeting.summary.amounts.join(', ')}`);
  }

  lines.push('', `_Generated with Nād.local (${speakers.size} speaker${speakers.size === 1 ? '' : 's'}) — Private Offline Meeting Minutes_`);
  return lines.join('\n');
}

export function toEmailDraft(meeting: MeetingRecord): { subject: string; body: string } {
  const subject = `Meeting Minutes: ${meeting.title} (${new Date(meeting.createdAt).toLocaleDateString('en-IN')})`;
  const bodyLines = [
    meeting.title,
    `Date: ${formattedDate(meeting.createdAt)}`,
    `Duration: ${formatDuration(meeting.durationSec)} | Language: ${meeting.language.toUpperCase()}`,
    '',
    'SUMMARY',
    meeting.summary.overview,
    '',
  ];

  if (meeting.summary.decisions.length > 0) {
    bodyLines.push('DECISIONS');
    meeting.summary.decisions.forEach((d, idx) => bodyLines.push(`${idx + 1}. ${d}`));
    bodyLines.push('');
  }

  if (meeting.summary.actionItems.length > 0) {
    bodyLines.push('ACTION ITEMS');
    meeting.summary.actionItems.forEach((a) => {
      const status = a.done ? '[Done]' : '[Open]';
      const meta = [a.owner, a.due ? `Due: ${a.due}` : ''].filter(Boolean).join(' | ');
      bodyLines.push(`- ${status} ${a.text}${meta ? ` (${meta})` : ''}`);
    });
    bodyLines.push('');
  }

  if (meeting.summary.amounts.length > 0) {
    bodyLines.push(`Key Amounts: ${meeting.summary.amounts.join(', ')}`);
    bodyLines.push('');
  }

  bodyLines.push('Note: Attach the downloaded password-protected PDF before sending, and share the password separately.');
  return { subject, body: bodyLines.join('\n') };
}

export function toGoogleChatText(meeting: MeetingRecord): string {
  const lines = [
    `*${meeting.title}*`,
    `_${formattedDate(meeting.createdAt)} · ${formatDuration(meeting.durationSec)} · ${meeting.language.toUpperCase()}_`,
    '',
    `*Summary:* ${meeting.summary.overview}`,
  ];
  if (meeting.summary.decisions.length > 0) {
    lines.push('', '*Decisions:*');
    meeting.summary.decisions.forEach((d) => lines.push(`• ${applyBoldActionHighlights(d, '*')}`));
  }
  if (meeting.summary.actionItems.length > 0) {
    lines.push('', '*Action Items:*');
    meeting.summary.actionItems.forEach((a) => {
      lines.push(`• ${a.done ? '✓' : '☐'} ${applyBoldActionHighlights(a.text, '*')}${a.owner ? ` (*${a.owner}*)` : ''}${a.due ? ` — due ${a.due}` : ''}`);
    });
  }
  return lines.join('\n');
}

export function toZohoCliqText(meeting: MeetingRecord): string {
  const lines = [
    `### ${meeting.title}`,
    `Date: ${formattedDate(meeting.createdAt)} | Duration: ${formatDuration(meeting.durationSec)} | Lang: ${meeting.language.toUpperCase()}`,
    '',
    `**Summary**\n${meeting.summary.overview}`,
  ];
  if (meeting.summary.decisions.length > 0) {
    lines.push('', '**Decisions**');
    meeting.summary.decisions.forEach((d) => lines.push(`- ${applyBoldActionHighlights(d, '**')}`));
  }
  if (meeting.summary.actionItems.length > 0) {
    lines.push('', '**Action Items**');
    meeting.summary.actionItems.forEach((a) => {
      lines.push(`- [${a.done ? 'x' : ' '}] ${applyBoldActionHighlights(a.text, '**')}${a.owner ? ` (@${a.owner})` : ''}${a.due ? ` | Due: ${a.due}` : ''}`);
    });
  }
  return lines.join('\n');
}

export function toPlainText(meeting: MeetingRecord): string {
  const speakers = speakerLabelMap(meeting);
  const lines = [
    meeting.title,
    '='.repeat(Math.min(60, Math.max(12, meeting.title.length))),
    `Date: ${formattedDate(meeting.createdAt)}`,
    `Duration: ${formatDuration(meeting.durationSec)} | Language: ${meeting.language.toUpperCase()} | Mode: ${meeting.privacyMode}`,
    '',
    'SUMMARY',
    meeting.summary.overview,
    '',
  ];

  if (meeting.summary.decisions.length > 0) {
    lines.push('DECISIONS');
    meeting.summary.decisions.forEach((d, i) => lines.push(`${i + 1}. ${d}`));
    lines.push('');
  }

  if (meeting.summary.actionItems.length > 0) {
    lines.push('ACTION ITEMS');
    meeting.summary.actionItems.forEach((a) => {
      lines.push(`- [${a.done ? 'x' : ' '}] ${a.text}${a.owner ? ` (${a.owner})` : ''}${a.due ? ` [Due: ${a.due}]` : ''}`);
    });
    lines.push('');
  }

  lines.push('TRANSCRIPT');
  for (const seg of meeting.segments) {
    const label = speakers.get(seg.speakerId) || 'Speaker';
    lines.push(`[${formatTimestamp(seg.startSec)}] ${label}: ${seg.text}${seg.flagged ? ' [FLAGGED]' : ''}`);
  }
  return lines.join('\n');
}

export function toMarkdown(meeting: MeetingRecord): string {
  const speakers = speakerLabelMap(meeting);
  const lines = [
    `# ${meeting.title}`,
    '',
    `- **Date:** ${formattedDate(meeting.createdAt)}`,
    `- **Duration:** ${formatDuration(meeting.durationSec)}`,
    `- **Language:** ${meeting.language.toUpperCase()}`,
    `- **Privacy:** ${meeting.privacyMode === 'local' ? 'Local Only (On-Device)' : 'BYOK Cloud'}`,
    '',
    '## Summary',
    '',
    meeting.summary.overview,
    '',
  ];

  if (meeting.summary.decisions.length > 0) {
    lines.push('## Decisions', '');
    meeting.summary.decisions.forEach((d) => lines.push(`- ${applyBoldActionHighlights(d, '**')}`));
    lines.push('');
  }

  if (meeting.summary.actionItems.length > 0) {
    lines.push('## Action Items', '');
    meeting.summary.actionItems.forEach((a) => {
      lines.push(`- [${a.done ? 'x' : ' '}] ${applyBoldActionHighlights(a.text, '**')}${a.owner ? ` — **${a.owner}**` : ''}${a.due ? ` *(Due: ${a.due})*` : ''}`);
    });
    lines.push('');
  }

  if (meeting.summary.amounts.length > 0) {
    lines.push('## Key Amounts', '', meeting.summary.amounts.join(' · '), '');
  }

  lines.push('## Transcript', '');
  for (const seg of meeting.segments) {
    const label = speakers.get(seg.speakerId) || 'Speaker';
    lines.push(`**[${formatTimestamp(seg.startSec)}] ${label}:** ${applyBoldActionHighlights(seg.text, '**')}${seg.flagged ? ' ⭐' : ''}`);
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Builds URL-safe WhatsApp share link capped below safe mobile limits (~1,800 chars).
 */
export function buildWhatsAppUrl(text: string): string {
  const maxChars = 1750;
  const trimmed = text.length > maxChars ? `${text.slice(0, maxChars - 40)}\n\n...(Full minutes copied/exported)` : text;
  return `https://wa.me/?text=${encodeURIComponent(trimmed)}`;
}

/**
 * Builds URL-safe mailto draft capped below common client limits (~1,800 chars).
 */
export function buildMailtoUrl(subject: string, body: string): string {
  const maxBody = 1600;
  const trimmed = body.length > maxBody ? `${body.slice(0, maxBody - 45)}\n\n...(Attach full PDF minutes to view all lines.)` : body;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(trimmed)}`;
}

export function triggerBlobDownload(content: string | Blob, filename: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Copies text using the async Clipboard API with an off-screen textarea fallback
 * so copy works reliably inside mobile WebViews, iframes, and restricted contexts.
 */
export async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}
