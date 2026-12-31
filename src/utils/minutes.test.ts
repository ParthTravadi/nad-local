import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGlossary,
  calculateSavings,
  evaluatePasswordStrength,
  extractMeetingSummary,
  formatDuration,
  formatTimestamp,
  mergeSpeakers,
  parseRawTranscriptToSegments,
  refreshSummaryPreservingTasks,
  renameSpeaker,
  sanitizeFilename,
} from './minutes';

test('formatTimestamp formats mm:ss and hh:mm:ss cleanly', () => {
  assert.equal(formatTimestamp(0), '00:00');
  assert.equal(formatTimestamp(75), '01:15');
  assert.equal(formatTimestamp(3665), '01:01:05');
});

test('formatDuration produces concise human labels', () => {
  assert.equal(formatDuration(45), '45s');
  assert.equal(formatDuration(120), '2m');
  assert.equal(formatDuration(135), '2m 15s');
  assert.equal(formatDuration(3720), '1h 2m');
});

test('sanitizeFilename strips invalid filesystem characters', () => {
  assert.equal(sanitizeFilename('Q1 / Sales: Review? *2026*'), 'Q1-Sales-Review-2026');
  assert.equal(sanitizeFilename('   '), 'nad-local-minutes');
});

test('applyGlossary replaces English, Hindi, and Gujarati terms safely', () => {
  const glossary = [
    { id: '1', wrong: 'gst', right: 'GST' },
    { id: '2', wrong: 'जीएसटी', right: 'GST' },
    { id: '3', wrong: 'યુપીઆઈ', right: 'UPI' },
  ];
  const out = applyGlossary('Send gst invoice with जीएसटी and યુપીઆઈ now.', glossary);
  assert.equal(out, 'Send GST invoice with GST and UPI now.');
});

test('parseRawTranscriptToSegments parses timestamps and speaker names', () => {
  const raw = '[00:10] Ramesh: Order fixed at ₹50,000.\n[00:30] Priya: I will send invoice tomorrow.';
  const { speakers, segments } = parseRawTranscriptToSegments(raw);
  assert.equal(speakers.length, 2);
  assert.equal(segments.length, 2);
  assert.equal(segments[0].startSec, 10);
  assert.equal(segments[1].startSec, 30);
  assert.equal(speakers[0].label, 'Ramesh');
  assert.equal(speakers[1].label, 'Priya');
});

test('extractMeetingSummary captures decisions, actions, amounts, and dates across EN/HI/GU', () => {
  const raw = [
    'Ramesh: आज सूरत ऑर्डर ₹4,85,000 पर तय हुआ।',
    'Priya: I will send the GST invoice by Friday 4 PM.',
    'Kiran: રાજકોટ માટે ₹3,40,000 નક્કી થયું છે.',
  ].join('\n');
  const { speakers, segments } = parseRawTranscriptToSegments(raw);
  const summary = extractMeetingSummary(segments, speakers);
  assert.equal(summary.decisions.length, 2);
  assert.equal(summary.actionItems.length, 1);
  assert.ok(summary.amounts.includes('₹4,85,000'));
  assert.ok(summary.amounts.includes('₹3,40,000'));
  assert.ok(summary.dates.some((d) => d === 'Friday 4 PM'));
  assert.equal(summary.actionItems[0].due, 'Friday 4 PM');
});

test('renameSpeaker and mergeSpeakers update transcripts consistently', () => {
  const { speakers, segments } = parseRawTranscriptToSegments(
    'Speaker 1: Hello\nSpeaker 2: Hi\nSpeaker 3: Agreed'
  );
  const renamed = renameSpeaker(speakers, 'spk-1', 'Ramesh (Owner)');
  assert.equal(renamed[0].label, 'Ramesh (Owner)');

  const merged = mergeSpeakers(renamed, segments, 'spk-3', 'spk-1');
  assert.equal(merged.speakers.length, 2);
  assert.equal(merged.segments[2].speakerId, 'spk-1');
});

test('calculateSavings computes positive INR savings for local-first routing', () => {
  const est = calculateSavings(20, 5, 80);
  assert.ok(est.firefliesMonthlyInr > est.m3MonthlyInr);
  assert.ok(est.annualSavingsVsFirefliesInr > 0);
  assert.equal(est.manualHoursSavedMonthly, 5);
});

test('evaluatePasswordStrength classifies passwords accurately', () => {
  assert.equal(evaluatePasswordStrength(''), 'Empty');
  assert.equal(evaluatePasswordStrength('12345'), 'Weak');
  assert.equal(evaluatePasswordStrength('Abcd1234'), 'Fair');
  assert.equal(evaluatePasswordStrength('Nad!SecurePass2026'), 'Strong');
});

test('refreshSummaryPreservingTasks keeps done flags and manual tasks on speaker edits', () => {
  const { speakers, segments } = parseRawTranscriptToSegments(
    'Speaker 1: I will send the GST invoice Friday.'
  );
  const base = extractMeetingSummary(segments, speakers);
  const existing = {
    ...base,
    actionItems: [
      { ...base.actionItems[0], done: true },
      { id: 'act-manual-1', text: 'Call CA before Tuesday', done: false },
    ],
  };
  const renamed = renameSpeaker(speakers, 'spk-1', 'Priya');
  const refreshed = refreshSummaryPreservingTasks(existing, segments, renamed);
  assert.equal(refreshed.actionItems.length, 2);
  assert.equal(refreshed.actionItems[0].owner, 'Priya');
  assert.equal(refreshed.actionItems[0].done, true);
  assert.equal(refreshed.actionItems[1].id, 'act-manual-1');
});
