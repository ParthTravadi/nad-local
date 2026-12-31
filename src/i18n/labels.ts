import type { UiLocale } from '../types';

export interface UiStrings {
  navWorkspace: string;
  navLibrary: string;
  navSettings: string;
  newMeeting: string;
  importAudio: string;
  startRecording: string;
  stopRecording: string;
  flagMoment: string;
  generateMinutes: string;
  tabTranscript: string;
  tabSummary: string;
  tabShare: string;
  copyWhatsApp: string;
  downloadEncryptedPdf: string;
  searchPlaceholder: string;
  localOnlyBadge: string;
  cloudByokBadge: string;
  consentReminder: string;
  installApp: string;
  offlineBanner: string;
  emptyMeetings: string;
}

export const UI_STRINGS: Record<UiLocale, UiStrings> = {
  en: {
    navWorkspace: 'Workspace',
    navLibrary: 'Library',
    navSettings: 'Settings',
    newMeeting: 'New Meeting',
    importAudio: 'Import Audio',
    startRecording: 'Start Recording',
    stopRecording: 'Stop & Save',
    flagMoment: 'Flag Moment',
    generateMinutes: 'Generate Minutes',
    tabTranscript: 'Transcript',
    tabSummary: 'Summary & Actions',
    tabShare: 'Share & PDF',
    copyWhatsApp: 'Copy for WhatsApp',
    downloadEncryptedPdf: 'Download Encrypted PDF',
    searchPlaceholder: 'Search meetings, speakers, ₹ amounts...',
    localOnlyBadge: 'Local Only',
    cloudByokBadge: 'BYOK Cloud',
    consentReminder: 'Confirm all participants consent to recording before you begin.',
    installApp: 'Install App',
    offlineBanner: 'Offline mode — recordings and transcripts save locally on your device.',
    emptyMeetings: 'No meetings yet. Record live, import a WhatsApp voice note, or paste notes.',
  },
  hi: {
    navWorkspace: 'वर्कस्पेस',
    navLibrary: 'लाइब्रेरी',
    navSettings: 'सेटिंग्स',
    newMeeting: 'नई मीटिंग',
    importAudio: 'ऑडियो जोड़ें',
    startRecording: 'रिकॉर्ड शुरू करें',
    stopRecording: 'रोकें और सेव करें',
    flagMoment: 'महत्वपूर्ण चिह्नित करें',
    generateMinutes: 'मिनट्स बनाएं',
    tabTranscript: 'ट्रांसक्रिप्ट',
    tabSummary: 'सारांश और कार्य',
    tabShare: 'शेयर और PDF',
    copyWhatsApp: 'WhatsApp के लिए कॉपी',
    downloadEncryptedPdf: 'पासवर्ड PDF डाउनलोड',
    searchPlaceholder: 'मीटिंग, वक्ता या ₹ राशि खोजें...',
    localOnlyBadge: 'केवल डिवाइस पर',
    cloudByokBadge: 'BYOK क्लाउड',
    consentReminder: 'रिकॉर्डिंग शुरू करने से पहले सभी प्रतिभागियों की सहमति सुनिश्चित करें।',
    installApp: 'ऐप इंस्टॉल करें',
    offlineBanner: 'ऑफ़लाइन मोड — रिकॉर्डिंग और नोट्स आपके डिवाइस पर सुरक्षित सेव हो रहे हैं।',
    emptyMeetings: 'अभी कोई मीटिंग नहीं है। लाइव रिकॉर्ड करें या WhatsApp ऑडियो जोड़ें।',
  },
  gu: {
    navWorkspace: 'વર્કસ્પેસ',
    navLibrary: 'લાઇબ્રેરી',
    navSettings: 'સેટિંગ્સ',
    newMeeting: 'નવી મીટિંગ',
    importAudio: 'ઑડિઓ ઉમેરો',
    startRecording: 'રેકોર્ડિંગ શરૂ કરો',
    stopRecording: 'રોકો અને સેવ કરો',
    flagMoment: 'મહત્વની ક્ષણ માર્ક કરો',
    generateMinutes: 'મિનિટ્સ બનાવો',
    tabTranscript: 'ટ્રાન્સક્રિપ્ટ',
    tabSummary: 'સારાંશ અને કામો',
    tabShare: 'શેર અને PDF',
    copyWhatsApp: 'WhatsApp માટે કૉપિ',
    downloadEncryptedPdf: 'પાસવર્ડ PDF ડાઉનલોડ',
    searchPlaceholder: 'મીટિંગ, વક્તા અથવા ₹ રકમ શોધો...',
    localOnlyBadge: 'ફક્ત ડિવાઇસ પર',
    cloudByokBadge: 'BYOK ક્લાઉડ',
    consentReminder: 'રેકોર્ડિંગ શરૂ કરતાં પહેલાં બધા સભ્યોની સંમતિ મેળવી લો.',
    installApp: 'એપ ઇન્સ્ટોલ કરો',
    offlineBanner: 'ઑફલાઇન મોડ — રેકોર્ડિંગ અને નોટ્સ તમારા ડિવાઇસમાં સેવ થાય છે.',
    emptyMeetings: 'હજુ કોઈ મીટિંગ નથી. લાઇવ રેકોર્ડ કરો અથવા WhatsApp ઑડિઓ ઉમેરો.',
  },
};
