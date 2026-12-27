/**
 * Live multilingual E2E check (real Sarvam) for Hindi, English, Punjabi.
 * Runs against a live local API (default http://localhost:4000). Spends credits: run once.
 * Usage: node tools/e2e-live-languages.mjs
 * Writes evals/reports/e2e-live-languages.json
 */
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = process.env.BASE_URL || 'http://localhost:4000';
const results = [];
function record(group, name, pass, detail) {
  results.push({ group, name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${group}] ${name}${detail ? ` :: ${detail}` : ''}`);
}
async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(420_000),
  });
  return { http: res.status, ...(await res.json().catch(() => ({}))) };
}
async function chat(sid, text) {
  let res = await call('POST', `/api/v1/sessions/${sid}/chat`, { text });
  if (res.http === 503) res = await call('POST', `/api/v1/sessions/${sid}/chat`, { text });
  return res;
}

const SCRIPTS = {
  'hi-IN': /[\u0900-\u097F]/,
  'pa-IN': /[\u0A00-\u0A7F]/,
  'en-IN': /[A-Za-z]/,
};
const ALLOWED_INDIC = {
  'hi-IN': [0x0900, 0x097f],
  'pa-IN': [0x0a00, 0x0a7f],
};
const BRAND_OK = new Set(['PakkaKar', 'AI', 'OCR', 'PDF', 'ID']);
function latinWords(text) {
  return (String(text).match(/[A-Za-z]{3,}/g) || []).filter((word) => !BRAND_OK.has(word));
}
/** True when text leaks letters from another Indic script (shared danda punctuation allowed). */
function hasForeignIndic(text, lang) {
  const allowed = ALLOWED_INDIC[lang];
  if (!allowed) return false;
  for (let code = 0x0900; code <= 0x0d7f; code += 1) {
    if (code >= allowed[0] && code <= allowed[1]) continue;
    if (code === 0x0964 || code === 0x0965) continue;
    if (String(text).includes(String.fromCharCode(code))) return true;
  }
  return false;
}
function scriptOk(text, lang) {
  if (!text || typeof text !== 'string' || !text.trim()) return false;
  if (!SCRIPTS[lang].test(text)) return false;
  if (lang !== 'en-IN' && latinWords(text).length > 0) return false;
  if (hasForeignIndic(text, lang)) return false;
  return true;
}
function listStrings(value, key = null, out = []) {
  if (typeof value === 'string') {
    if (!['id', 'goalId', 'envelopeId', 'submissionId', 'mode', 'verdict', 'procrastinationType', 'category', 'key', 'status', 'audioUrl', 'type'].includes(key)) out.push(value);
    return out;
  }
  if (Array.isArray(value)) { for (const item of value) listStrings(item, key, out); return out; }
  if (value && typeof value === 'object') {
    for (const [childKey, child] of Object.entries(value)) listStrings(child, childKey, out);
  }
  return out;
}
function cardStringsOk(cardPayload, lang) {
  const skip = new Set(['verified', 'rejected', 'clarify', 'blank_page_freeze', 'overwhelm', 'distraction_loop', 'perfectionism']);
  const strings = listStrings(cardPayload).filter((s) => !skip.has(s) && !/^PK-/.test(s) && !/^[0-9a-f]{16,}$/i.test(s));
  const bad = strings.filter((s) => !scriptOk(s, lang));
  return { ok: bad.length === 0, bad };
}

const LANG_CASES = {
  'hi-IN': {
    name: 'Hindi',
    gibberish: 'asdkjh qweqwe zxcv',
    turns: ['मुझे आज 10 पन्ने पढ़ने हैं', 'शुरू करने से पहले बहुत घबराहट होती है', 'रील्स देखने में समय बर्बाद हो जाता है'],
    stuck: 'मुझे शुरू करने में डर लगता है और बोरिंग लग रहा है',
    excuse: 'कल परीक्षा है, 10 पेज नहीं हो पाएँगे, बहुत दबाव है',
    goalsQ: 'मेरे लक्ष्य क्या हैं और आज मुझे क्या करना चाहिए?',
    speakText: 'आज का एक छोटा कदम उठाइए और पहला पन्ना खोलिए।',
  },
  'en-IN': {
    name: 'English',
    gibberish: 'asdkjh qweqwe zxcv',
    turns: ['I want to read 10 pages today', 'I feel very nervous before starting', 'I waste time scrolling reels instead'],
    stuck: 'I feel stuck and bored starting this task',
    excuse: 'I have an exam tomorrow and need the evening to revise, too much pressure',
    goalsQ: 'What are my goals and what should I do today?',
    speakText: 'Take one small step today and open the first page.',
  },
  'pa-IN': {
    name: 'Punjabi',
    gibberish: 'asdkjh qweqwe zxcv',
    turns: ['ਮੈਂ ਅੱਜ 10 ਪੰਨੇ ਪੜ੍ਹਨੇ ਹਨ', 'ਸ਼ੁਰੂ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਬਹੁਤ ਘਬਰਾਹਟ ਹੁੰਦੀ ਹੈ', 'ਰੀਲਾਂ ਦੇਖਣ ਵਿੱਚ ਸਮਾਂ ਬਰਬਾਦ ਹੋ ਜਾਂਦਾ ਹੈ'],
    stuck: 'ਮੈਨੂੰ ਸ਼ੁਰੂ ਕਰਨ ਵਿੱਚ ਡਰ ਲੱਗਦਾ ਹੈ ਅਤੇ ਬੋਰਿੰਗ ਲੱਗਦਾ ਹੈ',
    excuse: 'ਕੱਲ੍ਹ ਪੇਪਰ ਹੈ, 10 ਪੰਨੇ ਪੂਰੇ ਨਹੀਂ ਹੋਣਗੇ, ਬਹੁਤ ਦਬਾਅ ਹੈ',
    goalsQ: 'ਮੇਰੇ ਟੀਚੇ ਕੀ ਹਨ ਅਤੇ ਅੱਜ ਮੈਨੂੰ ਕੀ ਕਰਨਾ ਚਾਹੀਦਾ ਹੈ?',
    speakText: 'ਅੱਜ ਇੱਕ ਛੋਟਾ ਕਦਮ ਚੁੱਕੋ ਅਤੇ ਪਹਿਲਾ ਪੰਨਾ ਖੋਲ੍ਹੋ।',
  },
};

const health = await call('GET', '/health');
if (!health.data || health.data.sarvamProvider !== 'live') {
  console.error('This live E2E requires a live provider. Health:', JSON.stringify(health));
  process.exit(1);
}

for (const [lang, cfg] of Object.entries(LANG_CASES)) {
  console.log(`\n=== ${cfg.name} (${lang}) ===`);
  const s = await call('POST', '/api/v1/sessions', { preferredLanguage: lang });
  record(lang, 'session created', s.status === true && s.data.preferredLanguage === lang, s.data?.id ?? JSON.stringify(s.error));
  const sid = s.data.id;

  // Gibberish onboarding guard
  let r = await chat(sid, cfg.gibberish);
  let reply = r.data?.replies?.[0];
  record(lang, 'gibberish: no card, script reply', r.status === true && Boolean(reply) && !reply.cardType && reply.language === lang && scriptOk(reply.text, lang),
    reply ? `lang=${reply.language} text="${reply.text.slice(0, 90)}" suggestions=${JSON.stringify(reply.suggestions)}` : JSON.stringify(r).slice(0, 200));
  record(lang, 'gibberish: suggestions in script', Array.isArray(reply?.suggestions) && reply.suggestions.length >= 1 && reply.suggestions.every((x) => scriptOk(x, lang)),
    JSON.stringify(reply?.suggestions));

  // Three meaningful onboarding turns
  let diag = null;
  for (let i = 0; i < cfg.turns.length; i += 1) {
    r = await chat(sid, cfg.turns[i]);
    const rep = r.data?.replies?.[0];
    const isLast = i === cfg.turns.length - 1;
    if (!isLast) {
      record(lang, `onboarding turn ${i + 1}: script reply + suggestions`, r.status === true && Boolean(rep) && !rep.cardType && rep.language === lang && scriptOk(rep.text, lang) && Array.isArray(rep.suggestions) && rep.suggestions.every((x) => scriptOk(x, lang)),
        rep ? `text="${rep.text.slice(0, 80)}" suggestions=${JSON.stringify(rep.suggestions)}` : JSON.stringify(r).slice(0, 200));
    } else {
      diag = rep?.cardType === 'diagnosis' ? rep : null;
      const strings = cardStringsOk(diag?.cardPayload ?? {}, lang);
      record(lang, 'onboarding turn 3: diagnosis card in script + suggestions', r.status === true && Boolean(diag) && diag.language === lang && scriptOk(diag.text, lang) && strings.ok && Array.isArray(diag.suggestions) && diag.suggestions.every((x) => scriptOk(x, lang)),
        diag ? `type=${diag.cardPayload.procrastinationType} text="${diag.text.slice(0, 70)}" badStrings=${JSON.stringify(strings.bad)}` : JSON.stringify(r).slice(0, 250));
    }
  }
  const vault = await call('GET', `/api/v1/sessions/${sid}/vault`);
  const goal = vault.data?.goals?.[0];
  const env = vault.data?.envelopes?.find((e) => e.goalId === goal?.id && e.status === 'locked');
  record(lang, 'goal + ₹20 envelope in script', Boolean(goal && env && env.amountInr === 20 && scriptOk(goal.title, lang)),
    `goal="${goal?.title}" envelope=${env?.amountInr}`);

  // Post-onboarding gibberish
  r = await chat(sid, cfg.gibberish);
  reply = r.data?.replies?.[0];
  record(lang, 'post-onboarding gibberish: script clarify, no card', r.status === true && Boolean(reply) && !reply.cardType && scriptOk(reply.text, lang),
    reply ? `"${reply.text.slice(0, 90)}"` : JSON.stringify(r).slice(0, 200));

  // Goals / progress question answered from context in script
  r = await chat(sid, cfg.goalsQ);
  reply = r.data?.replies?.[0];
  record(lang, 'goals question: script reply + suggestions', r.status === true && Boolean(reply) && scriptOk(reply.text, lang) && Array.isArray(reply.suggestions),
    reply ? `"${reply.text.slice(0, 110)}" suggestions=${JSON.stringify(reply.suggestions)}` : JSON.stringify(r).slice(0, 220));

  // Stuck -> first_step card in script
  r = await chat(sid, cfg.stuck);
  let firstStep = r.data?.replies?.find((m) => m.cardType === 'first_step');
  let fsOk = firstStep ? cardStringsOk(firstStep.cardPayload, lang) : { ok: false, bad: ['no card'] };
  record(lang, 'stuck: first_step card in script', r.status === true && Boolean(firstStep) && scriptOk(firstStep.text, lang) && fsOk.ok,
    firstStep ? `text="${firstStep.text.slice(0, 70)}" bad=${JSON.stringify(fsOk.bad).slice(0, 160)}` : JSON.stringify(r).slice(0, 250));

  // Genuine excuse -> downscale card in script, accept -> localized reply + vault flag
  r = await chat(sid, cfg.excuse);
  const down = r.data?.replies?.find((m) => m.cardType === 'downscale');
  const downOk = down ? cardStringsOk(down.cardPayload, lang) : { ok: false, bad: ['no downscale'] };
  record(lang, 'genuine excuse: downscale card in script', r.status === true && Boolean(down) && scriptOk(down.text, lang) && downOk.ok,
    down ? `mini="${down.cardPayload.miniGoal}" bad=${JSON.stringify(downOk.bad).slice(0, 180)}` : (r.data?.replies?.map((m) => m.text).join(' | ').slice(0, 180) || JSON.stringify(r).slice(0, 200)));
  if (down) {
    const acc = await call('POST', `/api/v1/sessions/${sid}/downscale/accept`, { envelopeId: down.cardPayload.envelopeId, accept: true });
    const msg = acc.data?.messages?.[0];
    record(lang, 'downscale accept: localized reply', acc.status === true && Boolean(msg) && scriptOk(msg.text, lang), msg ? `"${msg.text.slice(0, 100)}"` : JSON.stringify(acc).slice(0, 200));
  }

  // Language switch: only Hindi switches to English and sends one message (saves calls)
  if (lang === 'hi-IN') {
    const sw = await call('POST', `/api/v1/sessions/${sid}/language`, { preferredLanguage: 'en-IN' });
    record(lang, 'language switch hi->en persists', sw.status === true && sw.data?.preferredLanguage === 'en-IN');
    const vSwitch = await call('GET', `/api/v1/sessions/${sid}/vault`);
    const switchedGoal = vSwitch.data?.goals?.[0]?.title ?? '';
    record(lang, 'language switch syncs existing goal title to English',
      scriptOk(switchedGoal, 'en-IN') && !switchedGoal.includes('?'),
      `title="${switchedGoal}"`);
    const after = await chat(sid, 'What are my goals today?');
    const rep = after.data?.replies?.[0];
    record(lang, 'post-switch reply is English', after.status === true && rep?.language === 'en-IN' && scriptOk(rep.text, 'en-IN'),
      rep ? `lang=${rep.language} "${rep.text.slice(0, 100)}"` : JSON.stringify(after).slice(0, 200));
  }
}

// Punjabi voice/translation checks (one TTS + one STT round-trip + translate + UI labels)
console.log('\n=== Punjabi voice & translation ===');
const sPa = await call('POST', '/api/v1/sessions', { preferredLanguage: 'pa-IN' });
const speak = await call('POST', '/api/v1/voice/speak', { text: LANG_CASES['pa-IN'].speakText, language: 'pa-IN' });
const ttsOk = speak.status === true && Boolean(speak.data?.audioUrl);
record('pa-IN', 'Bulbul TTS Punjabi WAV', ttsOk, speak.data?.audioUrl ?? JSON.stringify(speak.error));
if (ttsOk) {
  const audio = await fetch(BASE + speak.data.audioUrl);
  const buf = Buffer.from(await audio.arrayBuffer());
  record('pa-IN', 'TTS audio serves WAV RIFF', audio.status === 200 && buf.subarray(0, 4).toString() === 'RIFF', `bytes=${buf.length}`);
  const stt = await call('POST', `/api/v1/sessions/${sPa.data.id}/voice/transcribe`, { audioBase64: buf.toString('base64'), mimeType: 'audio/wav', language: 'pa-IN' });
  record('pa-IN', 'Saaras Punjabi STT transcript in Gurmukhi', stt.status === true && typeof stt.data?.transcript === 'string' && SCRIPTS['pa-IN'].test(stt.data.transcript),
    `"${String(stt.data?.transcript ?? stt.message).slice(0, 100)}"`);
}
const tr = await call('POST', '/api/v1/translate', { texts: ['Open the first page.'], targetLanguage: 'pa-IN', sourceLanguage: 'en-IN' });
const paOut = tr.data?.translations?.[0];
record('pa-IN', 'Mayura en->pa translation in Gurmukhi', tr.status === true && scriptOk(paOut, 'pa-IN'), `"${String(paOut ?? tr.message).slice(0, 100)}"`);
const ui = await call('POST', '/api/v1/translate/ui', { texts: ['Vault', 'Notes', 'Unlocked', 'Appearance', 'Goal, excuse, or help...'], targetLanguage: 'pa-IN' });
const uiOut = ui.data?.translations ?? [];
record('pa-IN', 'UI labels in Gurmukhi', ui.status === true && uiOut.length === 5 && uiOut.every((x) => scriptOk(x, 'pa-IN')), JSON.stringify(uiOut));

const failed = results.filter((r) => !r.pass);
const report = {
  generatedAt: new Date().toISOString(),
  baseUrl: BASE,
  provider: health.data.sarvamProvider,
  totals: { cases: results.length, passed: results.length - failed.length, failed: failed.length },
  results,
};
await mkdir(new URL('../evals/reports/', import.meta.url), { recursive: true });
await writeFile(new URL('../evals/reports/e2e-live-languages.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
console.log(`\nLive language E2E: ${report.totals.passed}/${report.totals.cases} passed, ${failed.length} failed. Report: evals/reports/e2e-live-languages.json`);
if (failed.length) process.exitCode = 1;
