import type { TranscriptSegment } from '../types';

export type ActionKeywordCategory =
  | 'cost'
  | 'decision'
  | 'finance'
  | 'accounts'
  | 'sales'
  | 'stock'
  | 'critical'
  | 'escalate';

export interface HighlightSpan {
  start: number;
  end: number;
  text: string;
  category: ActionKeywordCategory;
}

export interface KeywordSummaryItem {
  category: ActionKeywordCategory;
  label: string;
  count: number;
  terms: string[];
}

export const CATEGORY_LABELS: Record<ActionKeywordCategory, string> = {
  cost: 'Cost',
  decision: 'Decision Making',
  finance: 'Finance',
  accounts: 'Accounts',
  sales: 'Sales',
  stock: 'Stock',
  critical: 'Critical',
  escalate: 'Escalate',
};

const CATEGORY_TERMS: Record<ActionKeywordCategory, string[]> = {
  cost: [
    'costing',
    'costs',
    'cost',
    'pricing',
    'price',
    'prices',
    'budget',
    'budgets',
    'expense',
    'expenses',
    'discount',
    'discounts',
    'margin',
    'margins',
    'rate',
    'rates',
    'लागत',
    'खर्च',
    'कीमत',
    'દર',
    'ખર્ચ',
    'કિંમત',
    'બજેટ',
  ],
  decision: [
    'decision making',
    'decisions',
    'decision',
    'decided',
    'decide',
    'finalized',
    'finalize',
    'final',
    'agreed',
    'agree',
    'approved',
    'approve',
    'confirmed',
    'confirm',
    'locked',
    'निर्णय',
    'तय हुआ',
    'मंजूर',
    'फाइनल',
    'सहमति',
    'નિર્ણય',
    'નક્કી થયું',
    'મંજૂર',
    'સંમત',
    'ફાઇનલ',
  ],
  finance: [
    'cash flow',
    'cashflow',
    'financial',
    'finance',
    'funding',
    'loan',
    'loans',
    'credit',
    'interest',
    'advance',
    'emi',
    'वित्त',
    'एडवांस',
    'क्रेडिट',
    'ફાઇનાન્સ',
    'એડવાન્સ',
    'ક્રેડિટ',
  ],
  accounts: [
    'accounting',
    'accounts',
    'account',
    'receivables',
    'receivable',
    'payables',
    'payable',
    'invoices',
    'invoice',
    'billing',
    'bill',
    'bills',
    'payments',
    'payment',
    'ledger',
    'tally',
    'gst',
    'upi',
    'tax',
    'taxes',
    'इनवॉइस',
    'भुगतान',
    'खाता',
    'बकाया',
    'બિલ',
    'ચૂકવણી',
    'ખાતું',
    'બાકી',
  ],
  sales: [
    'quotation',
    'quote',
    'quotes',
    'revenue',
    'pipeline',
    'customers',
    'customer',
    'clients',
    'client',
    'orders',
    'order',
    'sales',
    'sale',
    'deal',
    'deals',
    'target',
    'targets',
    'ऑर्डर',
    'ग्राहक',
    'कोटेशन',
    'बिक्री',
    'ઓર્ડર',
    'ગ્રાહક',
    'વેચાણ',
    'ભાવપત્રક',
  ],
  stock: [
    'raw material',
    'inventory',
    'warehouse',
    'shipment',
    'dispatch',
    'supplier',
    'suppliers',
    'delivery',
    'shortage',
    'cartons',
    'carton',
    'stocks',
    'stock',
    'supply',
    'batch',
    'डिस्पैच',
    'स्टॉक',
    'सप्लाई',
    'સ્ટોક',
    'ડિલિવરી',
    'સપ્લાય',
  ],
  critical: [
    'immediately',
    'immediate',
    'critical',
    'priority',
    'deadline',
    'blocker',
    'overdue',
    'urgent',
    'asap',
    'risk',
    'risks',
    'गंभीर',
    'तुरंत',
    'जरूरी',
    'અગત્યનું',
    'તાત્કાલિક',
    'જરૂરી',
  ],
  escalate: [
    'owner review',
    'escalation',
    'escalated',
    'escalate',
    'management',
    'blocked',
    'delayed',
    'delay',
    'alert',
    'hold',
    'एस्केलेट',
    'देरी',
    'એસ્કેલેટ',
    'વિલંબ',
  ],
};

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface CompiledTerm {
  regex: RegExp;
  category: ActionKeywordCategory;
}

const COMPILED_PATTERNS: CompiledTerm[] = (() => {
  const entries: Array<{ term: string; category: ActionKeywordCategory }> = [];
  (Object.keys(CATEGORY_TERMS) as ActionKeywordCategory[]).forEach((category) => {
    for (const term of CATEGORY_TERMS[category]) {
      entries.push({ term, category });
    }
  });
  // Match longest phrases first so "decision making" beats "decision"
  entries.sort((a, b) => b.term.length - a.term.length);

  return entries.map(({ term, category }) => {
    const isAscii = /^[A-Za-z0-9\s-]+$/.test(term);
    const escaped = escapeRegExp(term);
    const regex = isAscii
      ? new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi')
      : new RegExp(escaped, 'g');
    return { regex, category };
  });
})();

/**
 * Finds sorted, non-overlapping spans for high-priority MSME action words
 * (cost, decision making, finance, accounts, sales, stock, critical, escalate).
 */
export function findHighlightSpans(text: string): HighlightSpan[] {
  if (!text) return [];
  const rawMatches: HighlightSpan[] = [];

  for (const { regex, category } of COMPILED_PATTERNS) {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      rawMatches.push({
        start: m.index,
        end: m.index + m[0].length,
        text: m[0],
        category,
      });
      if (m.index === regex.lastIndex) regex.lastIndex++;
    }
  }

  // Prefer earlier start, then longer match
  rawMatches.sort((a, b) => a.start - b.start || b.end - a.end);

  const merged: HighlightSpan[] = [];
  let lastEnd = -1;
  for (const span of rawMatches) {
    if (span.start >= lastEnd) {
      merged.push(span);
      lastEnd = span.end;
    }
  }
  return merged;
}

/**
 * Splits a string into alternating plain and highlighted text segments
 * suitable for safe React JSX rendering or bold canvas PDF drawing.
 */
export function splitTextByHighlights(
  text: string
): Array<{ text: string; highlight: boolean; category?: ActionKeywordCategory }> {
  const spans = findHighlightSpans(text);
  if (spans.length === 0) return [{ text, highlight: false }];

  const parts: Array<{ text: string; highlight: boolean; category?: ActionKeywordCategory }> = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) {
      parts.push({ text: text.slice(cursor, span.start), highlight: false });
    }
    parts.push({ text: span.text, highlight: true, category: span.category });
    cursor = span.end;
  }
  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), highlight: false });
  }
  return parts;
}

/**
 * Wraps detected action keywords with Markdown/WhatsApp bold delimiters
 * while avoiding double-wrapping already formatted spans.
 */
export function applyBoldActionHighlights(text: string, marker: '*' | '**' = '**'): string {
  const spans = findHighlightSpans(text);
  if (spans.length === 0) return text;

  let out = '';
  let cursor = 0;
  for (const span of spans) {
    out += text.slice(cursor, span.start);
    const prevChar = span.start > 0 ? text[span.start - 1] : '';
    const nextChar = span.end < text.length ? text[span.end] : '';
    const alreadyWrapped = prevChar === '*' || nextChar === '*';
    out += alreadyWrapped ? span.text : `${marker}${span.text}${marker}`;
    cursor = span.end;
  }
  out += text.slice(cursor);
  return out;
}

/**
 * Summarizes detected action-word categories across all transcript segments.
 */
export function extractKeywordSummary(segments: TranscriptSegment[]): KeywordSummaryItem[] {
  const counts = new Map<ActionKeywordCategory, { count: number; terms: Set<string> }>();

  for (const seg of segments) {
    const spans = findHighlightSpans(seg.text);
    for (const span of spans) {
      const entry = counts.get(span.category) || { count: 0, terms: new Set<string>() };
      entry.count += 1;
      entry.terms.add(span.text.toLowerCase());
      counts.set(span.category, entry);
    }
  }

  return (Object.keys(CATEGORY_LABELS) as ActionKeywordCategory[])
    .filter((cat) => counts.has(cat))
    .map((category) => {
      const info = counts.get(category)!;
      return {
        category,
        label: CATEGORY_LABELS[category],
        count: info.count,
        terms: Array.from(info.terms).slice(0, 6),
      };
    });
}
