import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import type { MeetingRecord, MeetingTab } from '../types';
import {
  buildMailtoUrl,
  buildWhatsAppUrl,
  copyTextWithFallback,
  toEmailDraft,
  toGoogleChatText,
  toMarkdown,
  toPlainText,
  toWhatsAppText,
  toZohoCliqText,
  triggerBlobDownload,
} from '../utils/exporters';
import { extractKeywordSummary } from '../utils/highlights';
import {
  evaluatePasswordStrength,
  generateStrongPassword,
  sanitizeFilename,
} from '../utils/minutes';
import { exportEncryptedMeetingPdf } from '../utils/pdf-export';

interface SharePdfPanelProps {
  meeting: MeetingRecord;
  onNotify: (message: string) => void;
  onMarkReviewed: () => Promise<void>;
  onNavigateTab: (tab: MeetingTab) => void;
}

interface PendingShareAction {
  label: string;
  run: () => void | Promise<void>;
}

function openExternalLink(url: string, newTab: boolean) {
  const link = document.createElement('a');
  link.href = url;
  if (newTab) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const SharePdfPanel: React.FC<SharePdfPanelProps> = ({
  meeting,
  onNotify,
  onMarkReviewed,
  onNavigateTab,
}) => {
  const [pdfPassword, setPdfPassword] = useState('');
  const [includeTranscript, setIncludeTranscript] = useState(true);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [showMoreChannels, setShowMoreChannels] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingShareAction | null>(null);

  const whatsAppText = useMemo(() => toWhatsAppText(meeting), [meeting]);
  const emailDraft = useMemo(() => toEmailDraft(meeting), [meeting]);
  const googleChatText = useMemo(() => toGoogleChatText(meeting), [meeting]);
  const zohoCliqText = useMemo(() => toZohoCliqText(meeting), [meeting]);
  const keywordSummary = useMemo(
    () => extractKeywordSummary(meeting.segments),
    [meeting.segments]
  );

  const strength = evaluatePasswordStrength(pdfPassword);
  const isReviewed = Boolean(meeting.reviewedAt);
  const hasUrgentTerms = keywordSummary.some(
    (item) => item.category === 'critical' || item.category === 'escalate'
  );

  useEffect(() => {
    if (!pendingAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingAction(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingAction]);

  const guardShare = (label: string, run: () => void | Promise<void>) => {
    if (isReviewed) {
      void run();
      return;
    }
    setPendingAction({ label, run });
  };

  const handleConfirmReviewedAndShare = async () => {
    const action = pendingAction;
    setPendingAction(null);
    await onMarkReviewed();
    if (action) {
      await action.run();
    }
  };

  const copyText = async (target: string, text: string, label: string) => {
    const ok = await copyTextWithFallback(text);
    if (ok) {
      setCopiedTarget(target);
      onNotify(`${label} copied to clipboard.`);
      setTimeout(() => setCopiedTarget(null), 2200);
    } else {
      onNotify(`Could not access clipboard. Select text manually to copy.`);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator.share !== 'function') {
      await copyText('whatsapp', whatsAppText, 'WhatsApp summary');
      return;
    }
    try {
      await navigator.share({
        title: meeting.title,
        text: whatsAppText,
      });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        await copyText('whatsapp', whatsAppText, 'WhatsApp summary');
      }
    }
  };

  const handleExportPdf = async () => {
    setPdfError(null);
    setIsExportingPdf(true);
    try {
      const result = await exportEncryptedMeetingPdf(meeting, pdfPassword, includeTranscript);
      onNotify(
        result.encrypted
          ? `Downloaded password-protected PDF (${result.pageCount} page${result.pageCount === 1 ? '' : 's'}). Share the password separately.`
          : `Downloaded PDF (${result.pageCount} page${result.pageCount === 1 ? '' : 's'}).`
      );
    } catch (err) {
      setPdfError((err as Error)?.message || 'Failed to generate PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const baseName = sanitizeFilename(meeting.title);
  const reviewedTimeLabel = meeting.reviewedAt
    ? new Date(meeting.reviewedAt).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '';

  return (
    <div className="space-y-8">
      {/* Pre-Share Review & Manual Edit Prompt Banner */}
      {isReviewed ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-ink">
            <CheckCircle2 className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
            <span>
              Reviewed manually · <span className="text-ink-muted tabular-nums">{reviewedTimeLabel}</span>
            </span>
          </span>
          <button
            type="button"
            onClick={() => onNavigateTab('transcript')}
            className="text-sm font-medium text-brand hover:text-brand-hover cursor-pointer"
          >
            Edit again
          </button>
        </div>
      ) : (
        <section
          aria-label="Pre-share review reminder"
          className="rounded-xl border border-warn/40 bg-warn/5 p-5 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 max-w-2xl">
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-warn shrink-0" aria-hidden="true" />
                Review &amp; edit manually before sharing
              </h3>
              <p className="text-sm text-ink-secondary leading-relaxed">
                Check speaker labels, bold business action words (<strong>cost</strong>,{' '}
                <strong>decision</strong>, <strong>finance</strong>, <strong>accounts</strong>,{' '}
                <strong>sales</strong>, <strong>stock</strong>, <strong>critical</strong>,{' '}
                <strong>escalate</strong>), ₹ amounts, dates, and action items before sending externally.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('transcript')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Transcript
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('summary')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                Check Summary
              </button>
              <button
                type="button"
                onClick={() => {
                  void onMarkReviewed();
                  onNotify('Marked as reviewed. Ready to share.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-hover cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Mark Reviewed
              </button>
            </div>
          </div>
          {keywordSummary.length > 0 && (
            <p className="text-xs text-ink-secondary">
              Detected in this meeting:{' '}
              {keywordSummary.map((k, idx) => (
                <React.Fragment key={k.category}>
                  {idx > 0 && ' · '}
                  <strong className="font-semibold text-ink">
                    {k.label} ({k.count})
                  </strong>
                </React.Fragment>
              ))}
            </p>
          )}
        </section>
      )}

      {/* Section 1: Password-Protected Indic-Safe PDF */}
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h3 className="text-lg font-semibold text-ink flex items-center gap-2">
              <Lock className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
              Password-Protected PDF Export
            </h3>
            <p className="text-sm text-ink-secondary">
              Rendered locally using Indic-safe 2× DPI typography with bold action keywords so Hindi
              (Devanagari) and Gujarati conjuncts display crisply on WhatsApp and Email viewers.
            </p>
          </div>
          <span className="text-xs text-ink-muted tabular-nums">
            Client-side encryption · Zero uploads
          </span>
        </div>

        <div className="mt-5 space-y-2">
          <label htmlFor="pdf-password" className="block text-sm font-medium text-ink">
            PDF Open Password (recommended for confidential minutes)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <KeyRound
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="pdf-password"
                type="text"
                value={pdfPassword}
                onChange={(e) => setPdfPassword(e.target.value)}
                placeholder="Enter or generate password..."
                className="w-full rounded-lg border border-line bg-canvas pl-9 pr-3 py-2.5 text-sm font-mono text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface min-h-[44px]"
              />
            </div>
            <button
              type="button"
              onClick={() => setPdfPassword(generateStrongPassword(12))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Generate
            </button>
            {pdfPassword && (
              <button
                type="button"
                onClick={() => copyText('pdf-pw', pdfPassword, 'PDF password')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
              >
                {copiedTarget === 'pdf-pw' ? (
                  <Check className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Copy Password
              </button>
            )}
            <button
              type="button"
              onClick={() => guardShare(pdfPassword.trim() ? 'Download Encrypted PDF' : 'Download PDF', handleExportPdf)}
              disabled={isExportingPdf}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              {isExportingPdf ? 'Generating PDF...' : pdfPassword.trim() ? 'Download Encrypted PDF' : 'Download PDF'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-muted">
            <span>
              Strength:{' '}
              <strong
                className={
                  strength === 'Strong'
                    ? 'text-brand'
                    : strength === 'Fair'
                      ? 'text-warn'
                      : strength === 'Weak'
                        ? 'text-danger'
                        : 'text-ink-muted'
                }
              >
                {strength}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>Security tip: send the PDF via Email and share the password separately.</span>
          </div>
        </div>

        <label className="mt-4 inline-flex items-center gap-2 text-sm text-ink-secondary cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeTranscript}
            onChange={(e) => setIncludeTranscript(e.target.checked)}
            className="h-4 w-4 rounded border-line-strong accent-brand"
          />
          Include full speaker-labeled transcript below summary
        </label>

        {pdfError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {pdfError}
          </p>
        )}
      </section>

      {/* Section 2: Primary Messaging & Email */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-ink">Share to WhatsApp &amp; Email</h3>
          <span className="text-xs text-ink-muted">Primary channels</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* WhatsApp */}
          <article className="rounded-xl border border-line bg-surface p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-semibold text-ink">WhatsApp Summary</h4>
              <span className="text-xs text-ink-muted">Bold formatting</span>
            </div>
            <pre className="max-h-36 overflow-y-auto subtle-scroll rounded-lg bg-surface-subtle p-3 text-xs text-ink-secondary whitespace-pre-wrap font-sans leading-relaxed">
              {whatsAppText}
            </pre>
            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  guardShare('Copy for WhatsApp', () =>
                    copyText('whatsapp', whatsAppText, 'WhatsApp summary')
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                {copiedTarget === 'whatsapp' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                Copy for WhatsApp
              </button>
              <a
                href={buildWhatsAppUrl(whatsAppText)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!isReviewed) {
                    e.preventDefault();
                    setPendingAction({
                      label: 'Open WhatsApp',
                      run: () => openExternalLink(buildWhatsAppUrl(whatsAppText), true),
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-surface-subtle whitespace-nowrap min-h-[40px]"
              >
                <ExternalLink className="h-4 w-4" />
                Open WhatsApp
              </a>
            </div>
          </article>

          {/* Email */}
          <article className="rounded-xl border border-line bg-surface p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-semibold text-ink">Email Draft</h4>
              <span className="text-xs text-ink-muted">Attach PDF manually</span>
            </div>
            <pre className="max-h-36 overflow-y-auto subtle-scroll rounded-lg bg-surface-subtle p-3 text-xs text-ink-secondary whitespace-pre-wrap font-sans leading-relaxed">
              {`Subject: ${emailDraft.subject}\n\n${emailDraft.body}`}
            </pre>
            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              <a
                href={buildMailtoUrl(emailDraft.subject, emailDraft.body)}
                onClick={(e) => {
                  if (!isReviewed) {
                    e.preventDefault();
                    setPendingAction({
                      label: 'Open Email Draft',
                      run: () => {
                        window.location.href = buildMailtoUrl(emailDraft.subject, emailDraft.body);
                      },
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white hover:opacity-90 whitespace-nowrap min-h-[40px]"
              >
                <Mail className="h-4 w-4" />
                Open Email Draft
              </a>
              <button
                type="button"
                onClick={() =>
                  guardShare('Copy Email Draft', () =>
                    copyText('email', `${emailDraft.subject}\n\n${emailDraft.body}`, 'Email draft')
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                {copiedTarget === 'email' ? <Check className="h-4 w-4 text-brand" /> : <Copy className="h-4 w-4" />}
                Copy Text
              </button>
            </div>
          </article>
        </div>
      </section>

      {/* Section 3: Expandable More Channels & Portable Formats */}
      <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
        <button
          type="button"
          onClick={() => setShowMoreChannels((v) => !v)}
          aria-expanded={showMoreChannels}
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div>
            <h3 className="text-sm font-semibold text-ink">More channels &amp; formats</h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Google Chat, Zoho Chat (Cliq), Native Share, .TXT, and .MD exports
            </p>
          </div>
          {showMoreChannels ? (
            <ChevronUp className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
          )}
        </button>

        {showMoreChannels && (
          <div className="border-t border-line pt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Google Chat */}
              <article className="rounded-lg border border-line bg-canvas/60 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-ink flex items-center gap-1.5">
                    <MessageSquare className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                    Google Chat
                  </h4>
                  <span className="text-xs text-ink-muted">CORS-safe format</span>
                </div>
                <pre className="max-h-24 overflow-y-auto subtle-scroll rounded-md bg-surface p-2.5 text-xs text-ink-secondary whitespace-pre-wrap font-sans leading-relaxed">
                  {googleChatText}
                </pre>
                <div className="mt-auto flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      guardShare('Copy Google Chat', () =>
                        copyText('gchat', googleChatText, 'Google Chat message')
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[38px]"
                  >
                    {copiedTarget === 'gchat' ? <Check className="h-3.5 w-3.5 text-brand" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy Google Chat
                  </button>
                  <span className="text-[11px] text-ink-muted">/extras/webhook-relay.js</span>
                </div>
              </article>

              {/* Zoho Cliq */}
              <article className="rounded-lg border border-line bg-canvas/60 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-ink flex items-center gap-1.5">
                    <MessageSquare className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                    Zoho Chat (Cliq)
                  </h4>
                  <span className="text-xs text-ink-muted">Markdown card</span>
                </div>
                <pre className="max-h-24 overflow-y-auto subtle-scroll rounded-md bg-surface p-2.5 text-xs text-ink-secondary whitespace-pre-wrap font-sans leading-relaxed">
                  {zohoCliqText}
                </pre>
                <div className="mt-auto flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      guardShare('Copy Zoho Cliq', () =>
                        copyText('zoho', zohoCliqText, 'Zoho Cliq message')
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[38px]"
                  >
                    {copiedTarget === 'zoho' ? <Check className="h-3.5 w-3.5 text-brand" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy Zoho Cliq
                  </button>
                  <span className="text-[11px] text-ink-muted">No OAuth required</span>
                </div>
              </article>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-ink-secondary mr-1">Portable text:</span>
                <button
                  type="button"
                  onClick={() =>
                    guardShare('Download .TXT', () => {
                      triggerBlobDownload(toPlainText(meeting), `${baseName}.txt`, 'text/plain;charset=utf-8');
                      onNotify('Downloaded .txt transcript.');
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[36px]"
                >
                  <Download className="h-3.5 w-3.5" />
                  .TXT
                </button>
                <button
                  type="button"
                  onClick={() =>
                    guardShare('Download .MD', () => {
                      triggerBlobDownload(toMarkdown(meeting), `${baseName}.md`, 'text/markdown;charset=utf-8');
                      onNotify('Downloaded .md meeting minutes.');
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[36px]"
                >
                  <Download className="h-3.5 w-3.5" />
                  .MD
                </button>
              </div>

              <button
                type="button"
                onClick={() => guardShare('Native Mobile Share', handleNativeShare)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:text-brand-hover cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                Native Mobile Share
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Accessible Inline Pre-Share Review Modal */}
      {pendingAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4"
          onClick={() => setPendingAction(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-modal-title"
            className="w-full max-w-xl rounded-2xl border border-line bg-surface p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 id="review-modal-title" className="text-lg font-semibold text-ink">
                  Review Before Sharing
                </h3>
                <p className="text-sm text-ink-secondary">
                  Confirm manual edits before proceeding with <strong>{pendingAction.label}</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                aria-label="Close review dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl border border-line bg-canvas p-4 space-y-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">{meeting.title}</span>
                <span className="text-xs text-ink-muted tabular-nums">
                  {meeting.speakers.length} speaker{meeting.speakers.length === 1 ? '' : 's'} ·{' '}
                  {meeting.segments.length} turns
                </span>
              </div>

              {(hasUrgentTerms || meeting.summary.amounts.length > 0) && (
                <p className="text-xs text-warn font-medium flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Contains highlighted critical/escalate notes or financial figures — double-check accuracy.
                </p>
              )}

              {keywordSummary.length > 0 && (
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Action terms flagged:{' '}
                  {keywordSummary.map((k, idx) => (
                    <React.Fragment key={k.category}>
                      {idx > 0 && ' · '}
                      <strong className="font-semibold text-ink">
                        {k.label} ({k.count})
                      </strong>
                    </React.Fragment>
                  ))}
                </p>
              )}

              <ul className="text-xs text-ink-secondary space-y-1 list-disc pl-4">
                <li>Verify each speaker name matches who spoke on each turn</li>
                <li>Check highlighted numbers, costs, stock quantities, and dates</li>
                <li>Confirm critical or escalation items have the right owner</li>
              </ul>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink-muted hover:text-ink cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingAction(null);
                  onNavigateTab('transcript');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                Go Back &amp; Edit
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReviewedAndShare()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                Confirm &amp; Share
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
