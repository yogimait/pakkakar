import { withTransientRetry } from './helpers';
import type { LanguageCode } from './types';

export const EN_UI_LABELS = {
  // Header & Vault bar
  vaultBtn: 'Vault',
  notesBtn: 'Notes',
  preferredLanguage: 'Preferred language',
  unlocked: 'Unlocked',
  locked: 'Locked',
  forfeited: 'Forfeited',
  simulatedVault: 'Simulated vault',
  dayStreak: 'day streak',
  translating: 'Opening your passbook…',

  // Empty state & chat stream
  emptyHeading: "What's one thing you want to finish today?",
  emptyBody:
    'Type or record one daily goal against your ₹200 simulated deposit, or attach a PDF to kickstart the first step.',
  exampleRead: 'Read 10 pages',
  exampleClean: 'Clear my desk',
  listen: 'Listen',
  loadingAudio: 'Loading…',
  playReply: 'Play reply',
  newMessage: 'New message',
  thinking: 'Your reply is being prepared…',
  stillWorking: 'Still working…',
  pendingProof: 'Checking your proof…',
  pendingRetake: 'Checking fresh photo…',
  pendingFollowup: 'Reviewing your reply…',
  pendingFirstStep: 'Reading your PDF…',
  pendingVoice: 'Transcribing voice…',

  // Cards & statuses
  recommendedApproach: 'Recommended approach',
  patternDetails: 'Pattern details',
  modelEstimate: 'Model estimate',
  patternBlankPage: 'Blank-page freeze',
  patternOverwhelm: 'Overwhelm',
  patternDistraction: 'Distraction loop',
  patternPerfectionism: 'Perfectionism',
  patternPending: 'Pending diagnosis',

  playBrief: 'Play brief',
  readBrief: 'Read brief',
  hideBrief: 'Hide brief script',
  audioUnavailable: 'Audio unavailable — read brief below',
  minutesUnit: 'min',

  ifVerified: 'If verified:',
  unlockWord: 'unlock',
  toBuffer: 'to buffer',
  noRollover: 'No rollover',
  acceptSmallerGoal: 'Accept smaller goal',
  keepOriginal: 'Keep original',
  saving: 'Saving…',
  smallerGoalAccepted: 'Smaller goal accepted — reward pending proof',
  keptOriginalGoal: 'Kept original goal',

  writeOneLine: 'Write one line…',
  voiceBtn: 'Voice',
  stopBtn: 'Stop',
  replyBtn: 'Reply',
  checking: 'Checking…',
  recordingPrompt: 'Recording. Tap Stop when ready.',
  responseSubmitted: 'Response submitted',
  dailyRetakeUsed: 'Daily retake limit (1 per goal per day) already used.',
  takePhoto: 'Take photo',
  uploadPhoto: 'Upload photo',
  uploading: 'Uploading…',
  errWriteAnswer: 'Write a brief answer or record a voice reply.',
  errVoiceUnsupported: 'Voice recording is unavailable in this browser. Type your reply instead.',
  errMicDenied: 'Microphone permission denied. Type your answer below.',
  errVoiceReply: 'Request failed. Please try again.',
  errChooseImage: 'Please select a JPG, PNG, or WebP proof photo.',

  unlockedPast: 'unlocked',
  anotherCheckNeeded: 'Another check needed',
  proofRejected: 'Proof rejected',
  sealVerified: 'Verified',
  sealClarify: 'Clarify',
  sealRejected: 'Rejected',
  rolledOverToBuffer: 'rolled over to buffer',
  proofScoreUnavailable: 'Proof score unavailable (duplicate photo stopped early)',
  proofScore: 'Proof score',
  thresholdNote: '85-point verification threshold',
  view5Checks: 'View 5 checks',
  statusPassed: 'Passed',
  statusFailed: 'Failed',
  statusSkipped: 'Skipped',
  statusInfo: 'Info',
  refLabel: 'Ref',

  recalibrateHeading: "Let's make the next step easier",
  perDay: '/day',
  missedDays: 'missed days',
  planUpdated: 'Plan updated',
  trySmallerTarget: 'Try the smaller target',
  chooseCoachingStyle: 'Choose coaching style',
  changeCoachingStyle: 'Change coaching style',
  keepCurrentPlan: 'Keep current plan',
  cancel: 'Cancel',
  applyStyle: 'Apply style',

  // Composer
  proofFor: 'Proof for:',
  settledHint: "Today's envelope is settled. No funded goal left today.",
  setGoalFirstHint: 'Set an active daily goal first to submit proof.',
  composerPlaceholder: 'Goal, excuse, or help…',
  cameraBtn: 'Camera',
  proofPhotoBtn: 'Upload photo',
  pdfStarterBtn: 'PDF starter',
  recordingLabel: 'Recording',
  transcribing: 'Transcribing…',
  errMsgFailed: 'Request failed. Please try again.',
  errVoiceTranscribe: 'Voice transcription failed.',
  errSelectImage: 'Please select a JPG, PNG, or WebP proof photo.',
  errSelectPdf: 'Please select a PDF document.',
  errFileEmptyPdf: 'Selected PDF is empty.',
  errPdfTooBig: 'PDF exceeds 10 MB limit. Upload a smaller chapter or extract.',
  errImageEmpty: 'Selected image is empty.',
  errImageTooBig: 'Image exceeds 8 MB limit. Please compress or retake.',
  errUnsupportedFile: 'Unsupported file. Upload a JPG, PNG, WebP photo or a PDF document.',

  // Vault Drawer
  vaultTitle: 'Vault Ledger & Goals',
  vaultSubtitle: 'Simulated deposit · locked + unlocked + forfeited',
  retry: 'Retry',
  loadingVault: 'Loading vault…',
  dayPlanSuffix: 'day simulated plan',
  daysUnlocked: 'days unlocked',
  ofWord: 'of',
  goalsTitle: 'Goals',
  addGoal: 'Add goal',
  goalTitleLabel: 'Goal title',
  goalTitlePlaceholder: 'e.g. Read 10 pages with handwritten notes',
  categoryLabel: 'Category',
  proofRuleLabel: 'Proof rule (optional)',
  proofRulePlaceholder: 'Photo of notes',
  catStudy: 'Study',
  catReading: 'Reading',
  catCleaning: 'Cleaning',
  catFitness: 'Fitness',
  catCustom: 'Custom',
  saveGoal: 'Save goal',
  enterGoalError: 'Enter a clear daily goal.',
  noGoalsYet: 'No goals yet. Set one in chat or tap Add goal above.',
  noStakeToday: 'No stake today',
  todayWord: 'today',
  forfeitedToday: 'Forfeited today',
  statusActive: 'Active',
  statusArchived: 'Archived',
  statusCompleted: 'Completed',
  envelopesTitle: 'Daily & Buffer Envelopes',
  totalWord: 'total',
  noEnvelopes: 'Daily envelopes appear once a goal is active.',
  bufferStillLocked: 'Buffer · still locked',
  dailySlice: 'Daily slice',
  miniPrefix: 'Mini:',
  envRolledOver: 'Rolled over',
  ledgerStatement: 'Ledger Statement',
  noLedger: 'No ledger transitions recorded yet.',
  ledgerDeposit: 'Simulated deposit locked',
  ledgerDownscale: 'Mini-goal unlocked',
  ledgerRollover: 'Moved to buffer',
  ledgerForfeit: 'Forfeited (missed day)',
  receiptHash: 'Receipt hash',

  // Progress Drawer
  progressTitle: 'Verified notes',
  progressSubtitle: 'Searchable extracts saved from accepted proofs',
  searchNotesPlaceholder: 'Search verified notes…',
  searchingNotes: 'Searching verified notes…',
  noMatchingNotes: 'No matching notes found',
  noNotesYet: 'No verified notes yet',
  notesEmptyCopy: 'Verified notes will appear here after a proof is accepted.',
  readFullNote: 'Read full note',
  showLess: 'Show less',

  // Camera Modal
  liveProofPhoto: 'Live Proof Photo',
  cameraUnavailable: 'Live camera is unavailable here. Choose a photo file instead.',
  cameraDenied: 'Camera permission denied or no camera found. Upload a photo file instead.',
  choosePhotoFile: 'Upload photo',
  chooseFile: 'Upload photo',
  captureProof: 'Capture proof',

  // Generic errors (shared fallback string keeps UI translation lean; API errors use server message)
  errConnectApi: "Couldn't connect. Try again.",
  errValidation: 'Please check what you wrote and try again.',
  errNotFound: 'This session or item could not be found.',
  errInvalidState: 'That action is not available right now.',
  errDuplicate: 'This proof photo matches an earlier submission.',
  errRateLimited: 'Too many requests right now. Wait a moment and retry.',
  errAiUnavailable: 'AI helper is busy right now. Please try again.',
  errInternal: 'Request failed. Please try again.',
  errProofSubmit: 'Request failed. Please try again.',
  errPdfProcess: 'Request failed. Please try again.',
  errDownscale: 'Request failed. Please try again.',
  errFollowup: 'Request failed. Please try again.',
  errRetake: 'Request failed. Please try again.',
  errRecalibrate: 'Request failed. Please try again.',
  errVoiceSpeak: 'Voice playback unavailable.',
  errProgressLoad: 'Request failed. Please try again.',
  errVaultRefresh: 'Request failed. Please try again.',

  // Bahi mascot, loader, themes, rails & suggestions
  wakingPassbook: 'Opening your passbook…',
  wakingSlow: 'Still connecting. The server may be waking up.',
  bahiReconnect: "Couldn't connect. Try again.",
  appearanceBtn: 'Theme',
  appearanceMood: 'Mood',
  appearanceBrightness: 'Brightness',
  moodPassbook: 'Passbook',
  moodFocus: 'Focus',
  moodLibrary: 'Library',
  brightnessSystem: 'System',
  brightnessLight: 'Light',
  brightnessDark: 'Dark',
  bahiName: 'Bhai',
  bahiNudge: 'One small step. What can you do in five minutes?',
  bahiOverload: "Want to make today's goal smaller?",
  bahiListening: 'Recording. Tap Stop when ready.',
  bahiWaiting: 'Your reply is being prepared…',
  bahiVerifiedShort: 'Proof verified.',
  bahiRejectedShort: "Proof wasn't accepted. See why.",
  bahiReady: 'Keeping your place for today.',
  bahiSpeaking: 'Reading reply aloud…',
  askBahiBtn: 'Ask Bhai',
  askBahiPromptStart: 'Help me start in 5 minutes',
  askBahiPromptShrink: "Make today's goal smaller",
  askBahiPromptProof: 'How do I send proof today?',
  askBahiPromptGoal: 'Help me pick one clear goal today',
  contextTodayTitle: "Today's ledger",
  contextFundedLabel: 'Funded today',
  contextNextAction: 'Next step',
  contextSubmitProof: 'Send proof photo',
  contextStartChat: 'Set one daily goal',
  contextAllSettled: 'Settled for today',
  suggestionsAria: 'Suggested quick replies',
} as const;

export type UiLabelKey = keyof typeof EN_UI_LABELS;
export type UiLabels = Record<UiLabelKey, string>;

export interface BootCriticalStrings {
  wakingPassbook: string;
  wakingSlow: string;
  bahiReconnect: string;
  retry: string;
  appearanceBtn: string;
  moodPassbook: string;
  moodFocus: string;
  moodLibrary: string;
  brightnessSystem: string;
  brightnessLight: string;
  brightnessDark: string;
}

const BUNDLED_BOOT_STRINGS: Partial<Record<LanguageCode, BootCriticalStrings>> = {
  'en-IN': {
    wakingPassbook: EN_UI_LABELS.wakingPassbook,
    wakingSlow: EN_UI_LABELS.wakingSlow,
    bahiReconnect: EN_UI_LABELS.bahiReconnect,
    retry: EN_UI_LABELS.retry,
    appearanceBtn: EN_UI_LABELS.appearanceBtn,
    moodPassbook: EN_UI_LABELS.moodPassbook,
    moodFocus: EN_UI_LABELS.moodFocus,
    moodLibrary: EN_UI_LABELS.moodLibrary,
    brightnessSystem: EN_UI_LABELS.brightnessSystem,
    brightnessLight: EN_UI_LABELS.brightnessLight,
    brightnessDark: EN_UI_LABELS.brightnessDark,
  },
  'hi-IN': {
    wakingPassbook: 'आपका पासबुक खुल रहा है…',
    wakingSlow: 'अभी भी कनेक्ट हो रहा है। सर्वर शुरू हो रहा होगा।',
    bahiReconnect: 'कनेक्शन नहीं हो पाया। फिर कोशिश करें।',
    retry: 'फिर कोशिश करें',
    appearanceBtn: 'अंदाज़',
    moodPassbook: 'पासबुक',
    moodFocus: 'फ़ोकस',
    moodLibrary: 'लाइब्रेरी',
    brightnessSystem: 'सिस्टम',
    brightnessLight: 'हल्का',
    brightnessDark: 'गहरा',
  },
};

export function getBootCriticalStrings(lang: LanguageCode | null): BootCriticalStrings | null {
  if (!lang) return BUNDLED_BOOT_STRINGS['hi-IN'] ?? null;
  const bundled = BUNDLED_BOOT_STRINGS[lang];
  if (bundled) return bundled;
  const cached = getCachedUiLabels(lang);
  if (cached) {
    return {
      wakingPassbook: cached.wakingPassbook,
      wakingSlow: cached.wakingSlow,
      bahiReconnect: cached.bahiReconnect,
      retry: cached.retry,
      appearanceBtn: cached.appearanceBtn,
      moodPassbook: cached.moodPassbook,
      moodFocus: cached.moodFocus,
      moodLibrary: cached.moodLibrary,
      brightnessSystem: cached.brightnessSystem,
      brightnessLight: cached.brightnessLight,
      brightnessDark: cached.brightnessDark,
    };
  }
  return BUNDLED_BOOT_STRINGS[lang] ?? null;
}

export function getUniqueLabelCount(): number {
  return new Set(LABEL_KEYS.map((k) => EN_UI_LABELS[k].trim()).filter(Boolean)).size;
}

const LABEL_KEYS = Object.keys(EN_UI_LABELS) as UiLabelKey[];
const CACHE_PREFIX = 'pakkakar_ui_labels_v3_';
const memoryLabelCache = new Map<LanguageCode, UiLabels>([['en-IN', { ...EN_UI_LABELS }]]);
const inFlightLabelLoads = new Map<LanguageCode, Promise<UiLabels>>();

function readStoredLabels(lang: LanguageCode): UiLabels | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${lang}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UiLabels>;
    if (
      parsed &&
      typeof parsed === 'object' &&
      LABEL_KEYS.every((k) => typeof parsed[k] === 'string' && parsed[k]!.length > 0)
    ) {
      return parsed as UiLabels;
    }
  } catch {
    return null;
  }
  return null;
}

function writeStoredLabels(lang: LanguageCode, labels: UiLabels): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${CACHE_PREFIX}${lang}`, JSON.stringify(labels));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedUiLabels(lang: LanguageCode): UiLabels | null {
  const mem = memoryLabelCache.get(lang);
  if (mem) return mem;
  const stored = readStoredLabels(lang);
  if (stored) {
    memoryLabelCache.set(lang, stored);
    return stored;
  }
  return null;
}

export function setMemoryUiLabelsForTest(lang: LanguageCode, labels: UiLabels): void {
  memoryLabelCache.set(lang, labels);
}

export async function ensureUiLabels(
  lang: LanguageCode,
  translateUiFn: (input: {
    texts: string[];
    targetLanguage: LanguageCode;
  }) => Promise<{ translations: string[] }>
): Promise<UiLabels> {
  const cached = getCachedUiLabels(lang);
  if (cached) return cached;

  const existing = inFlightLabelLoads.get(lang);
  if (existing) return existing;

  const task = (async () => {
    const uniqueValues = Array.from(
      new Set(LABEL_KEYS.map((k) => EN_UI_LABELS[k].trim()).filter(Boolean))
    );
    const MAX_UI_BATCH = 200;
    const batches: string[][] = [];
    for (let i = 0; i < uniqueValues.length; i += MAX_UI_BATCH) {
      batches.push(uniqueValues.slice(i, i + MAX_UI_BATCH));
    }

    const bySource = new Map<string, string>();
    for (const texts of batches) {
      const res = await withTransientRetry(async () => {
        const out = await translateUiFn({ texts, targetLanguage: lang });
        if (out.translations.length !== texts.length) {
          throw new Error('Incomplete UI translation response.');
        }
        return out;
      });
      texts.forEach((src, i) => {
        const tr = (res.translations[i] ?? '').trim();
        if (tr) bySource.set(src, tr);
      });
    }

    const result = {} as UiLabels;
    for (const key of LABEL_KEYS) {
      const src = EN_UI_LABELS[key].trim();
      result[key] = bySource.get(src) || EN_UI_LABELS[key];
    }
    memoryLabelCache.set(lang, result);
    writeStoredLabels(lang, result);
    return result;
  })().finally(() => {
    inFlightLabelLoads.delete(lang);
  });

  inFlightLabelLoads.set(lang, task);
  return task;
}
