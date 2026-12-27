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
  translating: 'Translating…',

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
  thinking: 'Thinking…',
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
  recordingPrompt: 'Recording… tap Stop to submit.',
  responseSubmitted: 'Response submitted',
  dailyRetakeUsed: 'Daily retake limit (1 per goal per day) already used.',
  takePhoto: 'Take photo',
  uploadPhoto: 'Upload photo',
  uploading: 'Uploading…',
  errWriteAnswer: 'Write a brief answer or record a voice reply.',
  errVoiceUnsupported: 'Voice recording is unavailable in this browser. Type your reply instead.',
  errMicDenied: 'Microphone permission denied. Type your answer below.',
  errVoiceReply: 'Request failed. Please try again.',
  errChooseImage: 'Please choose an image file (JPG, PNG, WebP).',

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
  proofPhotoBtn: 'Proof photo',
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
  choosePhotoFile: 'Choose photo file',
  chooseFile: 'Choose file',
  captureProof: 'Capture proof',

  // Generic errors (shared fallback string keeps UI translation lean; API errors use server message)
  errConnectApi: 'Unable to connect to PakkaKar API.',
  errProofSubmit: 'Request failed. Please try again.',
  errPdfProcess: 'Request failed. Please try again.',
  errDownscale: 'Request failed. Please try again.',
  errFollowup: 'Request failed. Please try again.',
  errRetake: 'Request failed. Please try again.',
  errRecalibrate: 'Request failed. Please try again.',
  errVoiceSpeak: 'Voice playback unavailable.',
  errProgressLoad: 'Request failed. Please try again.',
  errVaultRefresh: 'Request failed. Please try again.',
} as const;

export type UiLabelKey = keyof typeof EN_UI_LABELS;
export type UiLabels = Record<UiLabelKey, string>;

const LABEL_KEYS = Object.keys(EN_UI_LABELS) as UiLabelKey[];
const CACHE_PREFIX = 'pakkakar_ui_labels_v1_';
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
  translateFn: (input: {
    texts: string[];
    targetLanguage: LanguageCode;
    sourceLanguage: LanguageCode;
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
    const chunks: string[][] = [];
    const CHUNK_SIZE = 10;
    for (let i = 0; i < uniqueValues.length; i += CHUNK_SIZE) {
      chunks.push(uniqueValues.slice(i, i + CHUNK_SIZE));
    }

    const MAX_CONCURRENCY = 2;
    const translatedChunks: string[][] = new Array(chunks.length);
    let nextIdx = 0;

    const translateWithRetry = async (texts: string[]) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await translateFn({
            texts,
            targetLanguage: lang,
            sourceLanguage: 'en-IN',
          });
          if (res.translations.length !== texts.length) {
            throw new Error('Incomplete UI translation response.');
          }
          return res.translations;
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          const status =
            err && typeof err === 'object' && 'statusCode' in err
              ? Number((err as { statusCode?: unknown }).statusCode)
              : 0;
          const retryable = status === 429 || status === 502 || status === 503 || status === 504;
          if (!retryable || /exhausted/i.test(msg) || attempt === 2) {
            throw err;
          }
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
      }
      throw new Error('UI translation failed.');
    };

    const worker = async () => {
      while (nextIdx < chunks.length) {
        const idx = nextIdx++;
        translatedChunks[idx] = await translateWithRetry(chunks[idx]);
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(MAX_CONCURRENCY, chunks.length) }, () => worker())
    );

    const bySource = new Map<string, string>();
    chunks.forEach((chunkTexts, chunkIdx) => {
      const translatedList = translatedChunks[chunkIdx] ?? [];
      chunkTexts.forEach((src, i) => {
        const tr = (translatedList[i] ?? '').trim();
        if (tr) bySource.set(src, tr);
      });
    });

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
