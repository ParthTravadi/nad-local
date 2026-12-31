export type LanguageCode = 'en' | 'hi' | 'gu';
export type UiLocale = 'en' | 'hi' | 'gu';
export type EngineId = 'web-speech' | 'tinyasr-wasm' | 'byok-cloud';
export type PrivacyMode = 'local' | 'byok-cloud';
export type NavSection = 'workspace' | 'library' | 'settings';
export type MeetingTab = 'transcript' | 'summary' | 'share';

export interface TranscriptSegment {
  id: string;
  speakerId: string;
  startSec: number;
  endSec: number;
  text: string;
  flagged?: boolean;
}

export interface SpeakerProfile {
  id: string;
  label: string;
  role?: string;
}

export interface MeetingBookmark {
  id: string;
  timeSec: number;
  note: string;
}

export interface ActionItem {
  id: string;
  text: string;
  owner?: string;
  due?: string;
  done: boolean;
}

export interface MeetingSummary {
  overview: string;
  decisions: string[];
  actionItems: ActionItem[];
  amounts: string[];
  dates: string[];
  generatedBy: 'local-rules' | 'byok-llm';
}

export interface MeetingRecord {
  id: string;
  title: string;
  createdAt: string; // ISO string
  durationSec: number;
  language: LanguageCode;
  privacyMode: PrivacyMode;
  engineUsed: EngineId;
  source: 'recorded' | 'imported' | 'note' | 'sample';
  audioMimeType?: string;
  audioFileName?: string;
  hasAudioBlob?: boolean;
  speakers: SpeakerProfile[];
  segments: TranscriptSegment[];
  bookmarks: MeetingBookmark[];
  summary: MeetingSummary;
  isSample?: boolean;
  lastEditedAt?: string;
  reviewedAt?: string;
}

export interface GlossaryEntry {
  id: string;
  wrong: string;
  right: string;
  note?: string;
}

export interface ByokConfig {
  enabled: boolean;
  provider: 'gemini' | 'openai-compatible';
  endpoint: string;
  model: string;
  apiKey: string; // Stored strictly in sessionStorage unless user opts in
  rememberInSessionOnly: boolean;
}

export interface DeviceCapabilities {
  userAgentSummary: string;
  isIOS: boolean;
  isAndroid: boolean;
  deviceMemoryGb: number | null;
  cpuCores: number;
  hasWebGPU: boolean;
  hasWasmSimd: boolean;
  hasOPFS: boolean;
  hasWakeLock: boolean;
  hasSpeechRecognition: boolean;
  hasSpeechProcessLocally: boolean;
  hasMediaRecorder: boolean;
  hasNativeShareFiles: boolean;
  recommendedMimeType: string;
  tierLabel: 'Tier 1 Full Support' | 'Tier 2 Best Effort (iOS)' | 'Limited Browser';
}

export interface SavingsEstimate {
  hoursPerMonth: number;
  localSharePct: number;
  otterMonthlyInr: number;
  firefliesMonthlyInr: number;
  sarvamMonthlyInr: number;
  m3MonthlyInr: number;
  annualSavingsVsFirefliesInr: number;
  annualSavingsVsOtterInr: number;
  manualHoursSavedMonthly: number;
}
