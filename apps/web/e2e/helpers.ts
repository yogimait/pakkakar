import { expect, type Page, type TestInfo } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { EN_UI_LABELS, type UiLabelKey } from '../src/lib/i18n';

export const MOCK_API_URL = 'http://localhost:4010';
export const LIVE_API_URL = 'http://localhost:4000';
export const SHOTS_DIR = path.resolve(process.cwd(), 'e2e/screenshots');
export const SAMPLE_PDF_PATH = path.resolve(process.cwd(), 'public/samples/sample-chapter.pdf');

export function ensureScreenshotsDir(): void {
  mkdirSync(SHOTS_DIR, { recursive: true });
}

export function recordMatrix(
  testInfo: TestInfo,
  items: Array<{
    id: string;
    priority: 'P0' | 'P1' | 'P2';
    mode: string;
    locale: string;
    evidence: string;
  }>
): void {
  for (const item of items) {
    testInfo.annotations.push({
      type: 'matrix',
      description: JSON.stringify(item),
    });
  }
}

export async function assertApiProvider(
  baseUrl: string,
  expectedProvider: 'mock' | 'live'
): Promise<void> {
  const res = await fetch(`${baseUrl}/health`);
  expect(res.ok).toBe(true);
  const body = (await res.json()) as { data?: { sarvamProvider?: string } };
  if (body.data?.sarvamProvider !== expectedProvider) {
    throw new Error(
      `Expected sarvamProvider=${expectedProvider} at ${baseUrl}/health, got ${JSON.stringify(body)}`
    );
  }
}

const HI_UI_MAP: Partial<Record<UiLabelKey, string>> = {
  vaultBtn: 'वॉल्ट',
  notesBtn: 'नोट्स',
  preferredLanguage: 'पसंदीदा भाषा',
  unlocked: 'अनलॉक',
  locked: 'लॉक',
  forfeited: 'ज़ब्त',
  simulatedVault: 'सिमुलेटेड वॉल्ट',
  dayStreak: 'दिन स्ट्रीक',
  emptyHeading: 'आज कौन-सा एक काम पूरा करना है?',
  emptyBody: 'अपने ₹200 सिमुलेटेड डिपॉज़िट के लिए एक लक्ष्य लिखें या PDF जोड़ें।',
  exampleRead: '10 पन्ने पढ़ें',
  exampleClean: 'मेज़ साफ़ करें',
  listen: 'सुनें',
  loadingAudio: 'लोड हो रहा है…',
  playReply: 'जवाब सुनें',
  newMessage: 'नया संदेश',
  thinking: 'जवाब तैयार हो रहा है…',
  stillWorking: 'अभी भी काम जारी है…',
  recommendedApproach: 'सुझाई गई विधि',
  patternDetails: 'पैटर्न विवरण',
  modelEstimate: 'मॉडल अनुमान',
  playBrief: 'संक्षेप सुनें',
  readBrief: 'संक्षेप पढ़ें',
  hideBrief: 'संक्षेप छिपाएं',
  minutesUnit: 'मिनट',
  proofFor: 'इसके लिए प्रमाण:',
  settledHint: 'आज का लिफ़ाफ़ा पूरा हो चुका है। आज कोई फंडेड लक्ष्य शेष नहीं है।',
  setGoalFirstHint: 'प्रमाण भेजने के लिए पहले एक सक्रिय लक्ष्य तय करें।',
  composerPlaceholder: 'लक्ष्य, बहाना, या मदद…',
  cameraBtn: 'कैमरा',
  proofPhotoBtn: 'फ़ोटो अपलोड करें',
  pdfStarterBtn: 'PDF शुरुआत',
  vaultTitle: 'वॉल्ट लेजर और लक्ष्य',
  retry: 'फिर कोशिश करें',
  goalsTitle: 'लक्ष्य',
  goalSessions: 'लक्ष्य सत्र',
  globalWallet: 'ग्लोबल वॉलेट',
  newGoalSession: 'नया लक्ष्य सत्र',
  totalAllocated: 'कुल आवंटित',
  lockedAtRisk: 'लॉक / जोखिम में',
  onboardingStatus: 'सेटअप जारी',
  practicalityScore: 'व्यावहारिकता स्कोर',
  timeLeftToProve: 'प्रमाण का समय शेष',
  leftSuffix: 'शेष',
  todaysChecklist: 'आज की चेकलिस्ट',
  sessionVault: 'सत्र वॉल्ट',
  rewardHeld: 'इनाम रोका गया',
  heldStatus: 'रोका गया',
  verifyingStatus: 'सत्यापन जारी',
  pendingStatus: 'लंबित',
  plan10DayStake: '₹200 लॉक · 10-दिन की योजना',
  counterProposal: 'सुझाया गया बदलाव',
  noChecklistYet: '3-चरण योजना स्वीकृत होने के बाद आज की चेकलिस्ट दिखेगी।',
  noStakeToday: 'आज कोई राशि नहीं',
  progressTitle: 'सत्यापित नोट्स',
  cancel: 'रद्द करें',
  wakingPassbook: 'आपका पासबुक खुल रहा है…',
  wakingSlow: 'अभी भी कनेक्ट हो रहा है। सर्वर शुरू हो रहा होगा।',
  bahiReconnect: 'कनेक्शन नहीं हो पाया। फिर कोशिश करें।',
  appearanceBtn: 'थीम',
  appearanceMood: 'अंदाज़',
  appearanceBrightness: 'रोशनी',
  moodPassbook: 'पासबुक',
  moodFocus: 'फ़ोकस',
  moodLibrary: 'लाइब्रेरी',
  brightnessSystem: 'सिस्टम',
  brightnessLight: 'हल्का',
  brightnessDark: 'गहरा',
  bahiName: 'भाई',
  bahiReady: 'आज का हिसाब तैयार है।',
  bahiListening: 'रिकॉर्डिंग चालू है। बोलने के बाद रोकें।',
  bahiWaiting: 'जवाब तैयार हो रहा है…',
  bahiSpeaking: 'जवाब पढ़ा जा रहा है…',
  bahiNudge: 'एक छोटा कदम। पाँच मिनट में क्या कर सकते हैं?',
  askBahiBtn: 'भाई से पूछें',
  askBahiPromptStart: '5 मिनट में शुरू करने में मदद करें',
  askBahiPromptGoal: 'आज एक साफ़ लक्ष्य चुनने में मदद करें',
  contextTodayTitle: 'आज का लेजर',
  contextFundedLabel: 'आज फंड किया गया',
  contextNextAction: 'अगला कदम',
  contextSubmitProof: 'प्रमाण फ़ोटो भेजें',
  contextStartChat: 'एक दैनिक लक्ष्य तय करें',
  contextAllSettled: 'आज का काम पूरा',
  suggestionsAria: 'सुझाए गए जवाब',
  errAiUnavailable: 'सहायक अभी व्यस्त है। कृपया फिर कोशिश करें।',
  errRateLimited: 'अभी बहुत अधिक अनुरोध हैं। थोड़ी देर में फिर कोशिश करें।',
  errConnectApi: 'कनेक्शन नहीं हो पाया। फिर कोशिश करें।',
};

const PA_UI_MAP: Partial<Record<UiLabelKey, string>> = {
  vaultBtn: 'ਵਾਲਟ',
  notesBtn: 'ਨੋਟਸ',
  preferredLanguage: 'ਪਸੰਦੀਦਾ ਭਾਸ਼ਾ',
  unlocked: 'ਅਨਲਾਕ',
  locked: 'ਲਾਕ',
  forfeited: 'ਜ਼ਬਤ',
  simulatedVault: 'ਸਿਮੂਲੇਟਿਡ ਵਾਲਟ',
  dayStreak: 'ਦਿਨ ਸਟ੍ਰੀਕ',
  emptyHeading: 'ਅੱਜ ਕਿਹੜਾ ਇੱਕ ਕੰਮ ਪੂਰਾ ਕਰਨਾ ਹੈ?',
  emptyBody: 'ਆਪਣੇ ₹200 ਸਿਮੂਲੇਟਿਡ ਡਿਪਾਜ਼ਿਟ ਲਈ ਇੱਕ ਟੀਚਾ ਲਿਖੋ ਜਾਂ PDF ਜੋੜੋ।',
  exampleRead: '10 ਪੰਨੇ ਪੜ੍ਹੋ',
  exampleClean: 'ਮੇਜ਼ ਸਾਫ਼ ਕਰੋ',
  listen: 'ਸੁਣੋ',
  thinking: 'ਜਵਾਬ ਤਿਆਰ ਹੋ ਰਿਹਾ ਹੈ…',
  recommendedApproach: 'ਸੁਝਾਇਆ ਤਰੀਕਾ',
  patternDetails: 'ਪੈਟਰਨ ਵੇਰਵਾ',
  proofFor: 'ਇਸ ਲਈ ਸਬੂਤ:',
  settledHint: 'ਅੱਜ ਦਾ ਲਿਫ਼ਾਫ਼ਾ ਪੂਰਾ ਹੋ ਚੁੱਕਾ ਹੈ।',
  composerPlaceholder: 'ਟੀਚਾ, ਬਹਾਨਾ, ਜਾਂ ਮਦਦ…',
  vaultTitle: 'ਵਾਲਟ ਲੇਜਰ ਅਤੇ ਟੀਚੇ',
  retry: 'ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ',
  noStakeToday: 'ਅੱਜ ਕੋਈ ਰਕਮ ਨਹੀਂ',
  progressTitle: 'ਪ੍ਰਮਾਣਿਤ ਨੋਟਸ',
  cancel: 'ਰੱਦ ਕਰੋ',
  wakingPassbook: 'ਤੁਹਾਡੀ ਪਾਸਬੁੱਕ ਖੁੱਲ੍ਹ ਰਹੀ ਹੈ…',
  wakingSlow: 'ਅਜੇ ਵੀ ਕਨੈਕਟ ਹੋ ਰਿਹਾ ਹੈ।',
  bahiReconnect: 'ਕਨੈਕਸ਼ਨ ਨਹੀਂ ਹੋ ਸਕਿਆ। ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
  appearanceBtn: 'ਥੀਮ',
  moodPassbook: 'ਪਾਸਬੁੱਕ',
  moodFocus: 'ਫ਼ੋਕਸ',
  moodLibrary: 'ਲਾਇਬ੍ਰੇਰੀ',
  brightnessSystem: 'ਸਿਸਟਮ',
  brightnessLight: 'ਹਲਕਾ',
  brightnessDark: 'ਗੂੜ੍ਹਾ',
  bahiName: 'ਭਾਈ',
  bahiReady: 'ਅੱਜ ਦਾ ਹਿਸਾਬ ਤਿਆਰ ਹੈ।',
  askBahiBtn: 'ਭਾਈ ਨੂੰ ਪੁੱਛੋ',
  contextTodayTitle: 'ਅੱਜ ਦਾ ਲੇਜਰ',
  contextFundedLabel: 'ਅੱਜ ਦੀ ਰਕਮ',
  contextNextAction: 'ਅਗਲਾ ਕਦਮ',
  goalSessions: 'ਟੀਚਾ ਸੈਸ਼ਨ',
  globalWallet: 'ਗਲੋਬਲ ਵਾਲਟ',
  newGoalSession: 'ਨਵਾਂ ਟੀਚਾ ਸੈਸ਼ਨ',
  todaysChecklist: 'ਅੱਜ ਦੀ ਚੈੱਕਲਿਸਟ',
  timeLeftToProve: 'ਸਬੂਤ ਲਈ ਬਾਕੀ ਸਮਾਂ',
  leftSuffix: 'ਬਾਕੀ',
  suggestionsAria: 'ਸੁਝਾਏ ਜਵਾਬ',
};

const HI_LOOKUP = buildSourceLookup(HI_UI_MAP, 'हिन्दी');
const PA_LOOKUP = buildSourceLookup(PA_UI_MAP, 'ਪੰਜਾਬੀ');

function buildSourceLookup(
  map: Partial<Record<UiLabelKey, string>>,
  prefix: string
): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, enVal] of Object.entries(EN_UI_LABELS) as [UiLabelKey, string][]) {
    const localized = map[k];
    out.set(enVal.trim(), localized ?? `${prefix} · ${enVal.trim()}`);
  }
  return out;
}

export function translateTextFixture(text: string, targetLang: string): string {
  const trimmed = text.trim();
  if (targetLang === 'en-IN') {
    if (trimmed.includes('आप') || trimmed.includes('आज') || trimmed.includes('किताब') || /[\u0900-\u097F]/.test(trimmed)) {
      return `English reply for: I want to read ten pages daily.`;
    }
    if (/[\u0A00-\u0A7F]/.test(trimmed)) {
      return `English translation: I want to read ten pages daily.`;
    }
    return trimmed;
  }
  if (targetLang === 'hi-IN') {
    const hit = HI_LOOKUP.get(trimmed);
    if (hit) return hit;
    return `हिन्दी: आज मुझे दस पन्ने पढ़ने हैं (${trimmed.slice(0, 24)})`;
  }
  if (targetLang === 'pa-IN') {
    const hit = PA_LOOKUP.get(trimmed);
    if (hit) return hit;
    return `ਪੰਜਾਬੀ: ਅੱਜ ਮੈਂ ਦਸ ਸਫ਼ੇ ਪੜ੍ਹਨਾ ਚਾਹੁੰਦਾ ਹਾਂ (${trimmed.slice(0, 24)})`;
  }
  if (targetLang === 'ta-IN') {
    return `தமிழ் · ${trimmed.slice(0, 32)}`;
  }
  return trimmed;
}

/**
 * Installs deterministic native-script fixtures on top of real `:4010` API state.
 * Database sessions, goals, envelopes, and ledger remain authentic mock API state.
 */
export async function installLocalizedRouteFixtures(page: Page): Promise<void> {
  await page.route('**/api/v1/translate/ui', async (route) => {
    const req = route.request();
    const post = req.postDataJSON() as { texts: string[]; targetLanguage: string };
    const translated = post.texts.map((t) => translateTextFixture(t, post.targetLanguage));
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        status: true,
        statusCode: 201,
        data: { translations: translated },
      }),
    });
  });

  await page.route('**/api/v1/translate', async (route) => {
    const req = route.request();
    const post = req.postDataJSON() as {
      texts: string[];
      targetLanguage: string;
      sourceLanguage?: string;
    };
    const translated = post.texts.map((t) => translateTextFixture(t, post.targetLanguage));
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        status: true,
        statusCode: 201,
        data: { translations: translated },
      }),
    });
  });

  await page.route('**/api/v1/sessions/*/chat', async (route) => {
    const resp = await route.fetch();
    if (!resp.ok()) {
      await route.fulfill({ response: resp });
      return;
    }
    const json = (await resp.json()) as {
      status: boolean;
      statusCode: number;
      data?: {
        session?: { preferredLanguage?: string };
        replies?: Array<{
          language: string;
          text: string;
          cardType: string | null;
          cardPayload: Record<string, unknown> | null;
          suggestions?: string[];
        }>;
      };
    };
    const lang = json.data?.session?.preferredLanguage ?? 'en-IN';
    if (json.data?.replies && (lang === 'hi-IN' || lang === 'pa-IN')) {
      for (const reply of json.data.replies) {
        if (reply.language === lang && !/[\u0900-\u097F\u0A00-\u0A7F]/.test(reply.text)) {
          reply.text = localizeAssistantFixtureText(reply.text, lang);
          if (Array.isArray(reply.suggestions)) {
            reply.suggestions = reply.suggestions.map((s) => localizeSuggestionFixture(s, lang));
          }
          if (reply.cardPayload && reply.cardType === 'diagnosis') {
            reply.cardPayload.title = lang === 'hi-IN' ? 'शुरुआत की हिचक' : 'ਸ਼ੁਰੂਆਤੀ ਝਿਜਕ';
            reply.cardPayload.summary =
              lang === 'hi-IN'
                ? 'पहली लाइन शुरू करने में रुकावट महसूस हो रही है।'
                : 'ਪਹਿਲੀ ਲਾਈਨ ਸ਼ੁਰੂ ਕਰਨ ਵਿੱਚ ਰੁਕਾਵਟ ਮਹਿਸੂਸ ਹੋ ਰਹੀ ਹੈ।';
            reply.cardPayload.dailyBehavior =
              lang === 'hi-IN'
                ? 'रोज़ पहले 2 पन्ने शांत मन से पढ़ें।'
                : 'ਰੋਜ਼ ਪਹਿਲੇ 2 ਪੰਨੇ ਸ਼ਾਂਤੀ ਨਾਲ ਪੜ੍ਹੋ।';
          }
          if (reply.cardPayload && reply.cardType === 'practicality') {
            reply.cardPayload.title =
              lang === 'hi-IN' ? '10-दिन की अध्ययन योजना' : '10-ਦਿਨਾਂ ਦੀ ਪੜ੍ਹਾਈ ਯੋਜਨਾ';
            reply.cardPayload.reason =
              lang === 'hi-IN'
                ? 'यह लक्ष्य 10 दिनों के लिए व्यावहारिक है।'
                : 'ਇਹ ਟੀਚਾ 10 ਦਿਨਾਂ ਲਈ ਵਿਵਹਾਰਕ ਹੈ।';
          }
        }
      }
    }
    await route.fulfill({
      status: resp.status(),
      headers: resp.headers(),
      body: JSON.stringify(json),
    });
  });
}

function localizeSuggestionFixture(s: string, lang: 'hi-IN' | 'pa-IN'): string {
  if (lang === 'hi-IN') {
    if (s.includes('Read')) return '10 पन्ने पढ़ें';
    if (s.includes('Clear')) return 'मेज़ साफ़ करें';
    if (s.includes('proof')) return 'प्रमाण कैसे भेजें?';
    if (s.includes('stuck')) return 'मैं अटक गया हूँ';
    return `हिन्दी: ${s}`;
  }
  if (s.includes('Read')) return '10 ਪੰਨੇ ਪੜ੍ਹੋ';
  if (s.includes('Clear')) return 'ਮੇਜ਼ ਸਾਫ਼ ਕਰੋ';
  if (s.includes('proof')) return 'ਸਬੂਤ ਕਿਵੇਂ ਭੇਜੀਏ?';
  if (s.includes('stuck')) return 'ਮੈਂ ਅਟਕ ਗਿਆ ਹਾਂ';
  return `ਪੰਜਾਬੀ: ${s}`;
}

function localizeAssistantFixtureText(text: string, lang: 'hi-IN' | 'pa-IN'): string {
  if (lang === 'hi-IN') {
    return `हिन्दी जवाब: ${text.replace(/[A-Za-z]+/g, '').trim() || 'आज दफ़्तर या किताब से छोटा कदम शुरू करें।'}`;
  }
  return `ਪੰਜਾਬੀ ਜਵਾਬ: ${text.replace(/[A-Za-z]+/g, '').trim() || 'ਅੱਜ ਕਿਤਾਬ ਤੋਂ ਇੱਕ ਛੋਟਾ ਕਦਮ ਸ਼ੁਰੂ ਕਰੋ।'}`;
}

/** Builds a valid deterministic PNG buffer in memory using Node zlib (no native deps). */
export function createSyntheticPngBuffer(seed = 1, width = 240, height = 180): Buffer {
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3;
      const stripe = ((x + y + seed * 17) % 32) < 12 ? 40 : 210;
      raw[idx] = (stripe + seed * 29) & 0xff;
      raw[idx + 1] = ((y * 2 + seed * 53) % 240) & 0xff;
      raw[idx + 2] = ((x * 3 + seed * 71) % 240) & 0xff;
    }
  }
  const compressed = deflateSync(raw);

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const makeChunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcInput = Buffer.concat([typeBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}
