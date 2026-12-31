import { jsPDF } from 'jspdf';
import type { MeetingRecord } from '../types';
import { formatDuration, formatTimestamp, sanitizeFilename } from './minutes';
import { splitTextByHighlights } from './highlights';

/**
 * Generates an Indic-safe (Devanagari / Gujarati / Latin) password-protected PDF.
 * Why Canvas rasterization? Standard PDF fonts break Hindi & Gujarati matras/conjuncts.
 * Rendering via browser HarfBuzz shaping onto 2x DPI A4 canvases guarantees crisp glyphs.
 */
function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Guard against ultra-long unbroken tokens
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) chunk += ch;
          else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export async function exportEncryptedMeetingPdf(
  meeting: MeetingRecord,
  password: string,
  includeFullTranscript = true
): Promise<{ filename: string; pageCount: number; encrypted: boolean }> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with available system fonts
    }
  }

  // A4 at ~150 DPI equivalent for crisp text with lightweight file size
  const pageW = 1240;
  const pageH = 1754;
  const marginX = 88;
  const marginTop = 92;
  const marginBottom = 86;
  const contentW = pageW - marginX * 2;
  const fontStack = '"DM Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", system-ui, sans-serif';
  const displayStack = '"Plus Jakarta Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", system-ui, sans-serif';

  const pages: HTMLCanvasElement[] = [];
  let canvas = document.createElement('canvas');
  let ctx = canvas.getContext('2d')!;
  let y = marginTop;

  const startNewPage = (isFirst = false) => {
    canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageW, pageH);

    // Subtle top hairline brand mark
    ctx.fillStyle = '#0F6B52';
    ctx.fillRect(marginX, 42, isFirst ? 76 : 40, 6);
    ctx.font = `600 18px ${displayStack}`;
    ctx.fillStyle = '#5B5E65';
    ctx.fillText('Nād.local · Private Offline Meeting Minutes', marginX + (isFirst ? 92 : 54), 51);

    pages.push(canvas);
    y = marginTop;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - marginBottom) {
      startNewPage(false);
    }
  };

  const drawTextBlock = (
    text: string,
    opts: {
      font: string;
      color: string;
      lineHeight: number;
      indent?: number;
      spaceAfter?: number;
    }
  ) => {
    ctx.font = opts.font;
    ctx.fillStyle = opts.color;
    const indent = opts.indent ?? 0;
    const lines = wrapCanvasText(ctx, text, contentW - indent);
    for (const line of lines) {
      ensureSpace(opts.lineHeight);
      ctx.fillText(line, marginX + indent, y + opts.lineHeight * 0.78);
      y += opts.lineHeight;
    }
    if (opts.spaceAfter) y += opts.spaceAfter;
  };

  /**
   * Renders rich text with bold emphasis on business action keywords
   * (cost, decision making, finance, accounts, sales, stock, critical, escalate).
   */
  const drawRichTextBlock = (
    text: string,
    opts: {
      fontSize: number;
      family: string;
      color: string;
      lineHeight: number;
      indent?: number;
      spaceAfter?: number;
    }
  ) => {
    const indent = opts.indent ?? 0;
    const maxW = contentW - indent;
    const normalFont = `400 ${opts.fontSize}px ${opts.family}`;
    const boldFont = `700 ${opts.fontSize}px ${opts.family}`;

    type Run = { text: string; bold: boolean };
    const tokens: Run[] = [];
    for (const part of splitTextByHighlights(text)) {
      const chunks = part.text.split(/(\s+)/);
      for (const ch of chunks) {
        if (ch) tokens.push({ text: ch, bold: part.highlight });
      }
    }

    const lines: Run[][] = [];
    let current: Run[] = [];
    let curW = 0;

    for (const tok of tokens) {
      ctx.font = tok.bold ? boldFont : normalFont;
      const tokW = ctx.measureText(tok.text).width;
      const isSpace = /^\s+$/.test(tok.text);

      if (current.length === 0 && isSpace) continue;

      if (curW + tokW <= maxW || current.length === 0) {
        current.push(tok);
        curW += tokW;
      } else {
        lines.push(current);
        current = isSpace ? [] : [tok];
        curW = isSpace ? 0 : tokW;
      }
    }
    if (current.length > 0) lines.push(current);

    for (const line of lines) {
      ensureSpace(opts.lineHeight);
      let x = marginX + indent;
      const baseline = y + opts.lineHeight * 0.78;
      for (const run of line) {
        ctx.font = run.bold ? boldFont : normalFont;
        ctx.fillStyle = run.bold ? '#141517' : opts.color;
        ctx.fillText(run.text, x, baseline);
        x += ctx.measureText(run.text).width;
      }
      y += opts.lineHeight;
    }
    if (opts.spaceAfter) y += opts.spaceAfter;
  };

  startNewPage(true);

  // Title
  drawTextBlock(meeting.title, {
    font: `700 40px ${displayStack}`,
    color: '#141517',
    lineHeight: 52,
    spaceAfter: 12,
  });

  // Meta line
  const dateLabel = new Date(meeting.createdAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  drawTextBlock(
    `${dateLabel}  ·  ${formatDuration(meeting.durationSec)}  ·  Language: ${meeting.language.toUpperCase()}  ·  ${meeting.privacyMode === 'local' ? 'Local Only' : 'BYOK Cloud'}`,
    {
      font: `500 21px ${fontStack}`,
      color: '#5B5E65',
      lineHeight: 32,
      spaceAfter: 24,
    }
  );

  // Divider
  ctx.fillStyle = '#E4E4DF';
  ctx.fillRect(marginX, y, contentW, 2);
  y += 28;

  // Summary
  drawTextBlock('Executive Summary', {
    font: `700 26px ${displayStack}`,
    color: '#0F6B52',
    lineHeight: 38,
    spaceAfter: 8,
  });
  drawTextBlock(meeting.summary.overview, {
    font: `400 22px ${fontStack}`,
    color: '#1F2124',
    lineHeight: 34,
    spaceAfter: 26,
  });

  // Decisions
  if (meeting.summary.decisions.length > 0) {
    drawTextBlock('Key Decisions', {
      font: `700 26px ${displayStack}`,
      color: '#0F6B52',
      lineHeight: 38,
      spaceAfter: 8,
    });
    for (const decision of meeting.summary.decisions) {
      drawRichTextBlock(`•  ${decision}`, {
        fontSize: 21,
        family: fontStack,
        color: '#1F2124',
        lineHeight: 33,
        indent: 14,
        spaceAfter: 8,
      });
    }
    y += 16;
  }

  // Action Items
  if (meeting.summary.actionItems.length > 0) {
    drawTextBlock('Action Items', {
      font: `700 26px ${displayStack}`,
      color: '#0F6B52',
      lineHeight: 38,
      spaceAfter: 8,
    });
    for (const item of meeting.summary.actionItems) {
      const meta = [item.owner, item.due ? `Due: ${item.due}` : ''].filter(Boolean).join(' · ');
      const prefix = item.done ? '[Done]' : '[Pending]';
      drawRichTextBlock(`${prefix}  ${item.text}${meta ? `  (${meta})` : ''}`, {
        fontSize: 21,
        family: fontStack,
        color: '#1F2124',
        lineHeight: 33,
        indent: 14,
        spaceAfter: 8,
      });
    }
    y += 16;
  }

  // Key Amounts / Dates
  if (meeting.summary.amounts.length > 0 || meeting.summary.dates.length > 0) {
    ensureSpace(80);
    ctx.fillStyle = '#F7F7F5';
    ctx.fillRect(marginX, y, contentW, 86);
    y += 22;
    if (meeting.summary.amounts.length > 0) {
      drawTextBlock(`Amounts: ${meeting.summary.amounts.join('  ·  ')}`, {
        font: `600 20px ${fontStack}`,
        color: '#141517',
        lineHeight: 30,
        indent: 20,
      });
    }
    if (meeting.summary.dates.length > 0) {
      drawTextBlock(`Dates / Timeline: ${meeting.summary.dates.join('  ·  ')}`, {
        font: `500 19px ${fontStack}`,
        color: '#4D5057',
        lineHeight: 28,
        indent: 20,
      });
    }
    y += 28;
  }

  // Full Transcript
  if (includeFullTranscript && meeting.segments.length > 0) {
    ensureSpace(64);
    ctx.fillStyle = '#E4E4DF';
    ctx.fillRect(marginX, y, contentW, 2);
    y += 28;

    drawTextBlock('Speaker-Labeled Transcript', {
      font: `700 26px ${displayStack}`,
      color: '#0F6B52',
      lineHeight: 38,
      spaceAfter: 12,
    });

    const speakerMap = new Map(
      meeting.speakers.map((s) => [s.id, s.role ? `${s.label} (${s.role})` : s.label])
    );

    for (const seg of meeting.segments) {
      ensureSpace(64);
      const speakerLabel = speakerMap.get(seg.speakerId) || 'Speaker';
      drawTextBlock(
        `[${formatTimestamp(seg.startSec)}]  ${speakerLabel}${seg.flagged ? '  ·  Flagged' : ''}`,
        {
          font: `600 19px ${fontStack}`,
          color: seg.flagged ? '#B45309' : '#0F6B52',
          lineHeight: 28,
        }
      );
      drawRichTextBlock(seg.text, {
        fontSize: 21,
        family: fontStack,
        color: '#1F2124',
        lineHeight: 32,
        spaceAfter: 16,
      });
    }
  }

  // Page numbers & confidentiality footer
  const totalPages = pages.length;
  pages.forEach((pg, index) => {
    const pCtx = pg.getContext('2d')!;
    pCtx.fillStyle = '#E4E4DF';
    pCtx.fillRect(marginX, pageH - 64, contentW, 1.5);
    pCtx.font = `400 16px ${fontStack}`;
    pCtx.fillStyle = '#70747D';
    pCtx.fillText(
      password
        ? 'Password-protected export · Generated locally in browser by Nād.local'
        : 'Generated locally in browser by Nād.local',
      marginX,
      pageH - 36
    );
    const numText = `Page ${index + 1} of ${totalPages}`;
    const numW = pCtx.measureText(numText).width;
    pCtx.fillText(numText, pageW - marginX - numW, pageH - 36);
  });

  const cleanPass = password.trim();
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    ...(cleanPass
      ? {
          encryption: {
            userPassword: cleanPass,
            ownerPassword: `${cleanPass}-nad-owner`,
            userPermissions: ['print'],
          },
        }
      : {}),
  });

  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = pdf.internal.pageSize.getHeight();

  pages.forEach((pg, idx) => {
    if (idx > 0) pdf.addPage();
    const imgData = pg.toDataURL('image/jpeg', 0.9);
    pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  });

  const filename = `${sanitizeFilename(meeting.title)}${cleanPass ? '-protected' : ''}.pdf`;
  pdf.save(filename);

  return {
    filename,
    pageCount: totalPages,
    encrypted: Boolean(cleanPass),
  };
}
