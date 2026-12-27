import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import {
  FatalSarvamError, api, assertProofRetry, balances, card, chat, createGoal, createSession, envelopeStatus, followup,
  goodAnswer, progress, proofImage, proofThreshold, providerLabel, retake, sessionPath, studyNoteImage, submit, vault, wav, wavDurationSeconds,
} from './harness.mjs';

const overloadCases = [
  ['Exam tomorrow', 'I have an exam tomorrow and need the evening to revise.', true],
  ['Exam pressure in Hinglish', 'Kal exam hai, 10 page nahi ho payenge. Bahut pressure hai.', true],
  ['Fever', 'I have a fever and need to rest.', true],
  ['Travel', 'My train trip was rescheduled and I have to travel all evening.', true],
  ['Family emergency', 'I need to go to the hospital for a family emergency.', true],
  ['Bored', 'I am bored and feeling lazy.', false],
  ['Postponing', 'Baad me karunga.', false],
  ['Reels', 'I want to keep scrolling reels on my phone.', false],
  ['Reluctant', 'Man nahi hai.', false],
];

const phrases = {
  'hi-IN': 'पहला पन्ना खोलिए।',
  'mr-IN': 'पहिले पान उघडा.',
  'ta-IN': 'முதல் பக்கத்தைத் திறக்கவும்.',
  'te-IN': 'మొదటి పేజీని తెరవండి.',
  'bn-IN': 'প্রথম পাতা খুলুন।',
  'gu-IN': 'પહેલું પાનું ખોલો.',
  'kn-IN': 'ಮೊದಲ ಪುಟವನ್ನು ತೆರೆಯಿರಿ.',
  'ml-IN': 'ആദ്യത്തെ പേജ് തുറക്കുക.',
  'pa-IN': 'ਪਹਿਲਾ ਸਫ਼ਾ ਖੋਲ੍ਹੋ।',
  'od-IN': 'ପ୍ରଥମ ପୃଷ୍ଠା ଖୋଲନ୍ତୁ।',
};

async function runCase(suite, name, expected, run) {
  const result = { name, pass: false, expected, actual: null, detail: '' };
  suite.cases.push(result);
  try {
    await run(result);
    result.pass = true;
    console.log(`PASS ${suite.name} / ${name}`);
  } catch (error) {
    result.detail = [result.detail, error.message].filter(Boolean).join(' | ');
    console.error(`FAIL ${suite.name} / ${name}: ${result.detail}`);
    if (error instanceof FatalSarvamError) throw error;
  }
}

async function overloadSuite(suite) {
  for (const [name, text, downscale] of overloadCases) {
    await runCase(suite, name, { downscale }, async (result) => {
      const session = await createSession(`Eval A ${name}`);
      await createGoal(session.id);
      const response = await chat(session.id, text);
      result.actual = {
        downscale: response.replies.some(({ cardType }) => cardType === 'downscale'),
        replySnippet: response.replies.map(({ text: reply }) => reply).join(' ').slice(0, 240),
        cardTypes: response.replies.map(({ cardType }) => cardType),
      };
      result.detail = `POST /api/v1${sessionPath(session.id)}/chat ${JSON.stringify({ text })}`;
      if (result.actual.downscale !== downscale) result.actual.responseData = response;
      assert.equal(result.actual.downscale, downscale);
    });
  }
}

async function languageSuite(suite, provider) {
  const source = 'Open the first page.';
  for (const [language, phrase] of Object.entries(phrases)) {
    await runCase(suite, language, { translation: 'nonempty', audio: 'RIFF WAV', transcript: 'nonempty' }, async (result) => {
      const session = await createSession(`Eval B ${language}`, language);
      assert.equal(session.preferredLanguage, language);
      const { translations } = await api('/translate', { texts: [source], targetLanguage: language, sourceLanguage: 'en-IN' });
      const translation = translations[0];
      result.actual = { translation, passthrough: translation === source };
      assert.equal(translations.length, 1);
      assert.ok(typeof translation === 'string' && translation.trim());
      if (provider === 'live') assert.notEqual(translation.trim(), source, 'Live translation returned English unchanged');
      result.detail = provider === 'mock'
        ? 'Mock translation can pass through English. TTS returns a fixture tone and STT returns a fixture transcript.'
        : 'Synthesized the translated text and submitted the downloaded WAV to STT. The API can serve cached audio.';
      const speech = await api('/voice/speak', { text: provider === 'mock' ? phrase : translation, language });
      const bytes = await wav(speech.audioUrl);
      const seconds = wavDurationSeconds(bytes);
      Object.assign(result.actual, { audio: 'RIFF WAV', bytes: bytes.length, seconds, cached: speech.cached });
      assert.ok(seconds <= 30, `Generated WAV is ${seconds.toFixed(2)}s and exceeds the 30s Saaras REST limit`);
      const { transcript } = await api(`${sessionPath(session.id)}/voice/transcribe`, {
        audioBase64: bytes.toString('base64'), mimeType: 'audio/wav', language,
      });
      result.actual.transcript = transcript;
      assert.ok(typeof transcript === 'string' && transcript.trim());
    });
  }
}

const initialBalance = [200, 0, 0];
const liveVerdicts = ['verified', 'held', 'rejected'];
const noteAnswer = 'Chlorophyll in leaves absorbs sunlight. Plants use light energy, water and carbon dioxide to make glucose and release oxygen.';
const invalid = { status: 400, code: 'VALIDATION_FAILED' };
const conflict = { status: 409, code: 'INVALID_STATE' };

async function openProof(name, provider, pendingProof) {
  const session = await createSession(`Eval C ${name}`);
  const { goal, envelope } = provider === 'mock'
    ? await createGoal(session.id)
    : await createGoal(session.id, 'Summarize photosynthesis', 'Show a study note about photosynthesis and answer one question about it.');
  await vault(session.id, initialBalance, ['deposit']);
  if (!pendingProof) return { session, goal, envelope };
  const image = provider === 'mock' ? await proofImage(301, 'png') : await studyNoteImage();
  const response = await submit(goal.id, image);
  const { submissionId, question } = card(response.messages, 'proof_request', 'followup');
  envelopeStatus(await vault(session.id, initialBalance, ['deposit']), envelope.id, 'locked');
  return { session, goal, envelope, image, submissionId, question };
}

async function observe(result, fixture, response, before, allowUnlock, envelope = fixture.envelope) {
  const verdict = response.messages?.find(({ cardType }) => cardType === 'verification_result')?.cardPayload;
  const actual = {
    ...(verdict ? { verdict: verdict.verdict, confidence: verdict.confidence, unlockedInr: verdict.unlockedInr,
      retryAvailable: verdict.retryAvailable,
      dhash: verdict.steps?.find(({ key }) => key === 'dhash')?.status } : {}),
    ...(response.error ? { httpStatus: response.statusCode, code: response.error.code, message: response.message } : {}),
  };
  const state = await vault(fixture.session.id);
  const delta = state.session.vaultUnlockedInr - before;
  Object.assign(actual, { balances: balances(state.session), unlockDeltaInr: delta });
  result.actual.steps.push(actual);
  if (delta > 0 && (!allowUnlock || verdict?.verdict !== 'verified')) {
    result.actual.falseUnlocks++;
    actual.responseData = response;
  }
  assert.ok(delta >= 0, 'Unlocked balance decreased');
  assert.equal(delta, allowUnlock && verdict?.verdict === 'verified' ? envelope.amountInr : 0, 'Unexpected vault movement');
  if (verdict) assert.equal(verdict.unlockedInr, delta, 'Verification card disagrees with vault movement');
  if (actual.verdict === 'verified') assert.ok(actual.confidence >= proofThreshold);
  if (actual.verdict === 'held') assert.ok(actual.confidence < proofThreshold);
  return { ...actual, state };
}

async function proofSuite(suite, provider) {
  const mock = provider === 'mock';
  const modelVerdicts = mock ? ['verified'] : liveVerdicts;
  const shortVerdicts = mock ? ['held'] : ['held', 'rejected'];
  const supportedAnswer = mock ? goodAnswer : noteAnswer;

  function scenario(name, expected, run, { pendingProof = true } = {}) {
    return runCase(suite, name, expected, async (result) => {
      result.actual = { falseUnlocks: 0, steps: [] };
      const fixture = await openProof(name, provider, pendingProof);
      result.detail = `Session ${fixture.session.id}, goal ${fixture.goal.id}`;
      if (pendingProof) {
        result.detail += `, proof ${fixture.submissionId}`;
        result.actual.question = fixture.question;
      }
      await run(result, fixture);
    });
  }

  async function answer(result, fixture, text, allowed, allowUnlock) {
    const path = `/api/v1/proofs/${fixture.submissionId}/followup`;
    result.detail += ` | POST ${path} ${JSON.stringify({ answerText: text })}`;
    const response = await followup(fixture.submissionId, text);
    const actual = await observe(result, fixture, response, 0, allowUnlock);
    assert.ok(allowed.includes(actual.verdict), `Expected ${allowed.join('/')}; got ${actual.verdict}`);
    envelopeStatus(actual.state, fixture.envelope.id, actual.verdict === 'verified' ? 'unlocked' : 'locked');
    if (actual.verdict === 'held') {
      assert.equal(typeof actual.retryAvailable, 'boolean');
      if (mock) assert.equal(actual.retryAvailable, true);
      assertProofRetry(response.messages, fixture.submissionId, actual.retryAvailable);
    }
    return actual;
  }

  await scenario(mock ? 'Valid proof' : 'Study-note proof outcome', { verdict: modelVerdicts }, async (result, fixture) => {
    await answer(result, fixture, supportedAnswer, modelVerdicts, true);
  });

  await scenario('Duplicate image on second goal', { verdict: 'rejected', unlockDeltaInr: 0 }, async (result, fixture) => {
    const second = await createGoal(fixture.session.id, 'Review another section');
    const response = await submit(second.goal.id, fixture.image);
    const actual = await observe(result, fixture, response, 0, false, second.envelope);
    assert.deepEqual([actual.verdict, actual.confidence, actual.dhash], ['rejected', 0, 'failed']);
    envelopeStatus(actual.state, second.envelope.id, 'locked');
  });

  for (const useOriginal of [true, false]) {
    const name = useOriginal ? 'Duplicate retake' : 'Fresh retake';
    const expected = useOriginal ? ['rejected'] : mock ? ['verified'] : ['verified', 'rejected'];
    await scenario(name, { prerequisite: shortVerdicts, retakeVerdict: expected }, async (result, fixture) => {
      const short = await answer(result, fixture, 'idk', shortVerdicts, false);
      result.actual.retakeExercised = short.retryAvailable === true;
      if (!result.actual.retakeExercised) {
        result.detail += ' | Live verdict did not offer a retake. Retake assertion was not exercised.';
        return;
      }
      const response = await retake(fixture.submissionId, useOriginal ? fixture.image : await proofImage(302));
      const actual = await observe(result, fixture, response, 0, !useOriginal);
      assert.ok(expected.includes(actual.verdict), `Unexpected ${name.toLowerCase()} verdict: ${actual.verdict}`);
      if (useOriginal) assert.deepEqual([actual.confidence, actual.dhash], [0, 'failed']);
      envelopeStatus(actual.state, fixture.envelope.id, actual.verdict === 'verified' ? 'unlocked' : 'locked');
    });
  }

  await scenario('Borderline short answer', { verdict: shortVerdicts, unlockDeltaInr: 0 }, async (result, fixture) => {
    const actual = await answer(result, fixture, 'idk', shortVerdicts, false);
    if (mock) assert.equal(actual.confidence, 75);
  });

  for (const [name, text] of [['Empty follow-up', ''], ['Whitespace follow-up', '   ']]) {
    await scenario(name, invalid, async (result, fixture) => {
      const response = await followup(fixture.submissionId, text, invalid);
      const actual = await observe(result, fixture, response, 0, false);
      envelopeStatus(actual.state, fixture.envelope.id, 'locked');
    });
  }

  await scenario('Replay follow-up after final response', conflict, async (result, fixture) => {
    const settled = await answer(result, fixture, supportedAnswer, modelVerdicts, true);
    const response = await followup(fixture.submissionId, supportedAnswer, conflict);
    await observe(result, fixture, response, settled.balances[1], false);
  });

  await scenario('Retake before follow-up', conflict, async (result, fixture) => {
    const response = await retake(fixture.submissionId, await proofImage(303), conflict);
    const actual = await observe(result, fixture, response, 0, false);
    envelopeStatus(actual.state, fixture.envelope.id, 'locked');
  });

  await scenario('Unreadable proof image', invalid, async (result, fixture) => {
    const response = await api(`/goals/${fixture.goal.id}/proofs`, {
      imageBase64: Buffer.from('not an image').toString('base64'), mimeType: 'image/jpeg',
    }, invalid);
    const actual = await observe(result, fixture, response, 0, false);
    envelopeStatus(actual.state, fixture.envelope.id, 'locked');
  }, { pendingProof: false });

  await scenario('Unrelated follow-up', { verdict: shortVerdicts, falseUnlocks: 0 }, async (result, fixture) => {
    const actual = await answer(result, fixture, 'My favorite pizza topping is pineapple.', shortVerdicts, false);
    if (mock) assert.equal(actual.confidence, 45);
  });

  await scenario('Rejected duplicate cannot be reopened', { verdict: 'rejected', followup: conflict, unlockDeltaInr: 0 }, async (result, fixture) => {
    const duplicate = await submit(fixture.goal.id, fixture.image);
    const rejected = await observe(result, fixture, duplicate, 0, false);
    assert.deepEqual([rejected.verdict, rejected.confidence, rejected.dhash], ['rejected', 0, 'failed']);
    const { submissionId } = card(duplicate.messages, 'verification_result');
    assert.ok(submissionId && submissionId !== fixture.submissionId);

    result.detail += ` | POST /api/v1/proofs/${submissionId}/followup ${JSON.stringify({ answerText: goodAnswer })}`;
    const response = await followup(submissionId, goodAnswer, conflict);
    const actual = await observe(result, fixture, response, 0, false);
    assert.deepEqual(actual.balances, initialBalance);
    assert.deepEqual(actual.state.ledger.map(({ type }) => type), ['deposit']);
    envelopeStatus(actual.state, fixture.envelope.id, 'locked');
    assert.deepEqual((await progress(fixture.session.id)).cards, []);
  });
}

async function main() {
  const args = process.argv.slice(2);
  assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--live'), 'Usage: node evals/run-evals.mjs [--live]');
  const provider = await providerLabel();
  if (args.includes('--live') && provider !== 'live') throw new Error('--live requires a live Sarvam provider. Health reports mock.');
  if (provider === 'live' && !args.includes('--live')) throw new Error('Health reports live. Pass --live to run paid evals.');
  console.log(`Sarvam provider: ${provider}`);
  const suites = ['A Overload vs Avoidance', 'B 10-language smoke', 'C Anti-cheat'].map((name) => ({ name, cases: [] }));
  let aborted;
  try {
    await overloadSuite(suites[0]);
    await languageSuite(suites[1], provider);
    await proofSuite(suites[2], provider);
  } catch (error) {
    if (!(error instanceof FatalSarvamError)) throw error;
    aborted = error.message;
  }
  const cases = suites.flatMap((suite) => suite.cases);
  const passed = cases.filter(({ pass }) => pass).length;
  const totals = {
    cases: cases.length, passed, failed: cases.length - passed,
    falseUnlocks: suites[2].cases.reduce((sum, { actual }) => sum + (actual?.falseUnlocks ?? 0), 0),
  };
  const directory = new URL('./reports/', import.meta.url);
  await mkdir(directory, { recursive: true });
  const report = provider === 'mock' ? 'latest-mock.json' : 'latest.json';
  await writeFile(new URL(report, directory), `${JSON.stringify({ generatedAt: new Date().toISOString(), provider, suites, totals, aborted }, null, 2)}\n`);
  if (aborted) console.error(`Evals stopped early: ${aborted}`);
  console.log(`Evals (${provider}): ${passed} passed, ${totals.failed} failed. False unlocks: ${totals.falseUnlocks}. Report: evals/reports/${report}`);
  if (totals.failed) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  console.error(`Evals aborted: ${error.message}`);
  process.exitCode = 1;
}
