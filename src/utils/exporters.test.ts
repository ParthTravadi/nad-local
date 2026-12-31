import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMailtoUrl,
  buildWhatsAppUrl,
  toGoogleChatText,
  toMarkdown,
  toPlainText,
  toWhatsAppText,
  toZohoCliqText,
} from './exporters';
import { createSeedMeetings } from '../data/seed';

const sample = createSeedMeetings()[0];

test('toWhatsAppText includes bold title, summary, action words, and Nād.local footer', () => {
  const text = toWhatsAppText(sample);
  assert.ok(text.includes(`*${sample.title}*`));
  assert.ok(text.includes('*Summary*'));
  assert.ok(text.includes('₹4,85,000'));
  assert.ok(text.includes('Nād.local'));
  assert.ok(text.includes('Private Offline Meeting Minutes'));
  assert.ok(/\*cost\*/i.test(text) || /\*critical\*/i.test(text) || /\*accounts\*/i.test(text));
});

test('toGoogleChatText and toZohoCliqText format cleanly with bold action terms', () => {
  const gchat = toGoogleChatText(sample);
  const zoho = toZohoCliqText(sample);
  assert.ok(gchat.includes('*Summary:*'));
  assert.ok(zoho.includes(`### ${sample.title}`));
  assert.ok(/\*\*cost\*\*/i.test(zoho) || /\*\*critical\*\*/i.test(zoho) || /\*\*accounts\*\*/i.test(zoho));
});

test('toPlainText and toMarkdown retain speaker lines', () => {
  assert.ok(toPlainText(sample).includes('TRANSCRIPT'));
  assert.ok(toMarkdown(sample).includes('## Transcript'));
});

test('buildWhatsAppUrl and buildMailtoUrl cap extreme payload lengths safely', () => {
  const huge = 'a'.repeat(5000);
  const wa = buildWhatsAppUrl(huge);
  const mail = buildMailtoUrl('Test', huge);
  assert.ok(wa.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(wa.split('?text=')[1]).length <= 1800);
  assert.ok(mail.startsWith('mailto:?subject='));
  assert.ok(decodeURIComponent(mail.split('&body=')[1]).length <= 1700);
});
