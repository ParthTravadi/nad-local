import type { GlossaryEntry, MeetingRecord } from '../types';
import { extractMeetingSummary } from '../utils/minutes';

export const DEFAULT_GLOSSARY: GlossaryEntry[] = [
  { id: 'gl-1', wrong: 'gst', right: 'GST', note: 'Tax capitalization' },
  { id: 'gl-2', wrong: 'upi', right: 'UPI', note: 'Payment rails' },
  { id: 'gl-3', wrong: 'जीएसटी', right: 'GST', note: 'Keep acronym in reports' },
  { id: 'gl-4', wrong: 'યુપીઆઈ', right: 'UPI', note: 'Standardize payment term' },
];

export function createSeedMeetings(): MeetingRecord[] {
  const hindiSegments = [
    {
      id: 'h-1',
      speakerId: 'spk-1',
      startSec: 0,
      endSec: 18,
      text: 'नमस्ते टीम, आज Q1 डिस्ट्रीब्यूशन और अहमदाबाद डिस्पैच टाइमलाइन फाइनल करनी है।',
      flagged: false,
    },
    {
      id: 'h-2',
      speakerId: 'spk-2',
      startSec: 19,
      endSec: 42,
      text: 'हमारा सूरत ऑर्डर ₹4,85,000 का है। ग्राहक ने GST इनवॉइस के साथ 50% एडवांस UPI से भेजने की पुष्टि की है।',
      flagged: true,
    },
    {
      id: 'h-3',
      speakerId: 'spk-3',
      startSec: 44,
      endSec: 65,
      text: 'Agreed, cost locked at ₹1,220 per carton. Stock dispatch for the first batch is Friday 4 PM.',
      flagged: true,
    },
    {
      id: 'h-4',
      speakerId: 'spk-2',
      startSec: 67,
      endSec: 88,
      text: 'मैं कल सुबह ट्रांसपोर्ट कोटेशन और फाइनल पैकिंग लिस्ट WhatsApp पर शेयर करूंगा।',
      flagged: false,
    },
    {
      id: 'h-5',
      speakerId: 'spk-1',
      startSec: 90,
      endSec: 108,
      text: 'Critical: finance & accounts must review pending receivables above ₹50,000 before Monday sales review. Escalate any stock delay immediately.',
      flagged: false,
    },
  ];

  const hindiSpeakers = [
    { id: 'spk-1', label: 'Speaker 1', role: 'Owner' },
    { id: 'spk-2', label: 'Speaker 2', role: 'Sales' },
    { id: 'spk-3', label: 'Speaker 3', role: 'Logistics' },
  ];

  const gujaratiSegments = [
    {
      id: 'g-1',
      speakerId: 'spk-1',
      startSec: 0,
      endSec: 20,
      text: 'નમસ્તે, આજના કોટન યાર્ન સપ્લાય અને નવા ક્વાર્ટરના પેમેન્ટ ટર્મ્સ પર ચર્ચા કરીએ.',
      flagged: false,
    },
    {
      id: 'g-2',
      speakerId: 'spk-2',
      startSec: 22,
      endSec: 46,
      text: 'રાજકોટ ફેક્ટરી માટે ₹3,40,000 નો ઓર્ડર નક્કી થયું છે. 30 દિવસની ક્રેડિટ પર સંમત થયા છીએ.',
      flagged: true,
    },
    {
      id: 'g-3',
      speakerId: 'spk-1',
      startSec: 48,
      endSec: 68,
      text: 'સરસ. GST બિલ અને ડિલિવરી શેડ્યૂલ સોમવાર સુધી Email પર મોકલી દેજો.',
      flagged: false,
    },
    {
      id: 'g-4',
      speakerId: 'spk-2',
      startSec: 70,
      endSec: 92,
      text: 'Confirmed. I will send the quality inspection PDF and batch invoice tomorrow by 6 PM.',
      flagged: false,
    },
  ];

  const gujaratiSpeakers = [
    { id: 'spk-1', label: 'Mehta Ji', role: 'Procurement' },
    { id: 'spk-2', label: 'Kiran Patel', role: 'Supplier' },
  ];

  return [
    {
      id: 'sample-hi-dispatch',
      title: 'Sample · Surat & Ahmedabad Dispatch Review',
      createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
      durationSec: 112,
      language: 'hi',
      privacyMode: 'local',
      engineUsed: 'web-speech',
      source: 'sample',
      speakers: hindiSpeakers,
      segments: hindiSegments,
      bookmarks: [
        { id: 'bm-1', timeSec: 19, note: '₹4,85,000 Surat order advance confirmed' },
        { id: 'bm-2', timeSec: 44, note: 'Rate locked ₹1,220/carton' },
      ],
      summary: extractMeetingSummary(hindiSegments, hindiSpeakers),
      isSample: true,
    },
    {
      id: 'sample-gu-supplier',
      title: 'Sample · Cotton Yarn Supplier Terms (Rajkot)',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
      durationSec: 96,
      language: 'gu',
      privacyMode: 'local',
      engineUsed: 'web-speech',
      source: 'sample',
      speakers: gujaratiSpeakers,
      segments: gujaratiSegments,
      bookmarks: [{ id: 'bm-3', timeSec: 22, note: '₹3,40,000 order · 30-day credit agreed' }],
      summary: extractMeetingSummary(gujaratiSegments, gujaratiSpeakers),
      isSample: true,
    },
  ];
}
