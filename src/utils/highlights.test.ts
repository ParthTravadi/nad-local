import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBoldActionHighlights,
  extractKeywordSummary,
  findHighlightSpans,
  splitTextByHighlights,
} from './highlights';

test('findHighlightSpans detects all core business action categories without substring false positives', () => {
  const text = 'Cost review, decision making, finance advance, accounts invoice, sales order, stock dispatch, critical risk, escalate delay. Wholesale accosted.';
  const spans = findHighlightSpans(text);
  const categories = new Set(spans.map((s) => s.category));

  assert.ok(categories.has('cost'));
  assert.ok(categories.has('decision'));
  assert.ok(categories.has('finance'));
  assert.ok(categories.has('accounts'));
  assert.ok(categories.has('sales'));
  assert.ok(categories.has('stock'));
  assert.ok(categories.has('critical'));
  assert.ok(categories.has('escalate'));

  // "sale" must NOT match inside "Wholesale", "cost" must NOT match inside "accosted"
  assert.ok(!spans.some((s) => s.text.toLowerCase() === 'sale' && text.slice(s.start - 5, s.end).toLowerCase() === 'wholesale'));
  assert.ok(!spans.some((s) => s.text.toLowerCase() === 'cost' && text.slice(s.start - 2, s.end + 2).toLowerCase() === 'accosted'));
});

test('findHighlightSpans detects Hindi and Gujarati action words', () => {
  const hi = 'हमारा ऑर्डर और डिस्पैच तय हुआ। GST इनवॉइस के साथ देरी एस्केलेट करें।';
  const gu = 'રાજકોટ સ્ટોક અને ઓર્ડર નક્કી થયું છે. ચૂકવણી અગત્યનું છે.';

  const hiCats = new Set(findHighlightSpans(hi).map((s) => s.category));
  const guCats = new Set(findHighlightSpans(gu).map((s) => s.category));

  assert.ok(hiCats.has('sales'));
  assert.ok(hiCats.has('stock'));
  assert.ok(hiCats.has('decision'));
  assert.ok(hiCats.has('accounts'));
  assert.ok(hiCats.has('escalate'));

  assert.ok(guCats.has('stock'));
  assert.ok(guCats.has('sales'));
  assert.ok(guCats.has('decision'));
  assert.ok(guCats.has('accounts'));
  assert.ok(guCats.has('critical'));
});

test('splitTextByHighlights reconstructs original string verbatim', () => {
  const input = 'Please escalate the critical stock shortage before Monday.';
  const parts = splitTextByHighlights(input);
  assert.equal(parts.map((p) => p.text).join(''), input);
  assert.ok(parts.some((p) => p.highlight && p.text.toLowerCase() === 'escalate'));
  assert.ok(parts.some((p) => p.highlight && p.text.toLowerCase() === 'critical'));
  assert.ok(parts.some((p) => p.highlight && p.text.toLowerCase() === 'stock'));
});

test('applyBoldActionHighlights wraps terms cleanly without double wrapping', () => {
  const wa = applyBoldActionHighlights('Critical cost issue in *sales* accounts.', '*');
  assert.equal(wa, '*Critical* *cost* issue in *sales* *accounts*.');

  const md = applyBoldActionHighlights('Review finance and stock decisions.', '**');
  assert.equal(md, 'Review **finance** and **stock** **decisions**.');
});

test('extractKeywordSummary groups unique terms and counts across segments', () => {
  const items = extractKeywordSummary([
    { id: '1', speakerId: 's1', startSec: 0, endSec: 5, text: 'Cost is critical; escalate sales cost.' },
    { id: '2', speakerId: 's2', startSec: 6, endSec: 10, text: 'Accounts and finance approved.' },
  ]);
  const cost = items.find((i) => i.category === 'cost');
  assert.equal(cost?.count, 2);
  assert.ok(items.some((i) => i.category === 'critical'));
  assert.ok(items.some((i) => i.category === 'escalate'));
  assert.ok(items.some((i) => i.category === 'accounts'));
  assert.ok(items.some((i) => i.category === 'finance'));
});
