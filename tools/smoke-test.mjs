import assert from 'node:assert/strict';
import {
  absentId, acceptedPracticality, api, assertProofRetry, balances, card, chat, createGoal, createSession, envelopeStatus,
  followup, goodAnswer, progress, proofImage, proofThreshold, providerLabel, retake, sessionPath, submit, vault, wav,
} from '../evals/harness.mjs';

const deposit = ['deposit'];
const locked = [200, 0, 0];
const unlocked = [180, 20, 0];
const invalid = { status: 400, code: 'VALIDATION_FAILED' };
const conflict = { status: 409, code: 'INVALID_STATE' };
const overloadMessage = 'Kal exam hai, 10 page nahi ho payenge. Bahut pressure hai.';
const gibberish = 'asdkjh qweqwe zxcv';
let passed = 0;
let failed = 0;
let provider;

async function check(name, run) {
  try {
    await run();
    console.log(`PASS ${name}`);
    passed++;
  } catch (error) {
    console.error(`FAIL ${name}: ${error.message}`);
    failed++;
  }
}

async function goalSession(name) {
  const session = await createSession(`Smoke ${name}`);
  return { session, ...await createGoal(session.id) };
}

function verified(messages, amount, rollover = 0) {
  const result = card(messages, 'verification_result');
  assert.equal(result.verdict, 'verified');
  assert.equal(result.unlockedInr, amount);
  assert.equal(result.rolledOverInr, rollover);
  assert.ok(result.confidence >= proofThreshold);
}

function duplicate(messages) {
  const result = card(messages, 'verification_result');
  assert.equal(result.verdict, 'rejected');
  assert.equal(result.confidence, 0);
  assert.equal(result.steps.find(({ key }) => key === 'dhash')?.status, 'failed');
  assert.equal(result.unlockedInr, 0);
}

function assertChatLanguage(response, language) {
  assert.equal(response.userMessage.language, language);
  assert.ok(response.replies.length > 0, 'Expected an assistant reply');
  for (const reply of response.replies) {
    assert.equal(reply.language, language);
    if (reply.cardType === null) assert.ok(reply.text.trim(), 'Plain assistant reply is empty');
  }
}

await check('health envelope', async () => {
  provider = await providerLabel();
});

if (provider) {
  await check('session deposits ₹200 and records genesis entry', async () => {
    const session = await createSession('Smoke deposit');
    assert.deepEqual(balances(session), locked);
    const state = await vault(session.id, locked, deposit);
    assert.equal(state.ledger[0].lockedAfterInr, 200);
  });

  await check('gibberish does not consume an onboarding turn', async () => {
    const session = await createSession('Smoke onboarding');
    const clarification = await chat(session.id, gibberish);
    assertChatLanguage(clarification, 'en-IN');
    assert.ok(clarification.replies.every(({ cardType }) => cardType === null));
    assert.equal(clarification.session.onboardingComplete, false);
    assert.deepEqual((await vault(session.id, locked, deposit)).goals, []);

    for (const text of ['I want to read 10 pages today.', 'Too much pressure makes it hard to start.']) {
      const turn = await chat(session.id, text);
      assertChatLanguage(turn, 'en-IN');
      assert.ok(turn.replies.every(({ cardType }) => cardType !== 'diagnosis'));
      assert.equal(turn.session.onboardingComplete, false);
    }
    const third = await chat(session.id, 'I can read chapter one for 30 minutes daily for 10 days.');
    assertChatLanguage(third, 'en-IN');
    const diagnosis = card(third.replies, 'diagnosis');
    assert.ok(diagnosis.title.trim() && diagnosis.summary.trim());
    const plan = acceptedPracticality(third.replies);
    assert.deepEqual([plan.timeframeDays, plan.dailyMinutes, plan.allocatedInr, plan.totalDays], [10, 30, 200, 10]);
    assert.equal(third.session.practicalityScore, plan.score);
    assert.equal(third.session.onboardingComplete, true);
    const state = await vault(session.id, locked, deposit);
    assert.equal(state.goals.length, 1);
    assert.ok(state.envelopes.some((item) => item.kind === 'daily' && item.status === 'locked'
      && item.amountInr === 20 && item.goalId === state.goals[0].id));
  });

  await check('chat routes stuck messages to first step and handles general replies', async () => {
    const { session, goal } = await goalSession('chat routing');
    const stuck = await chat(session.id, 'I am stuck and feel too much pressure to begin.');
    assertChatLanguage(stuck, 'en-IN');
    const plan = card(stuck.replies, 'first_step');
    assert.equal(plan.goalTitle, goal.title);
    assert.equal(plan.steps.length, 3);
    assert.ok(stuck.replies.every(({ cardType }) => cardType !== 'downscale'));

    for (const text of ['I made some progress today.', 'I am bored and feeling lazy.', gibberish]) {
      const turn = await chat(session.id, text);
      assertChatLanguage(turn, 'en-IN');
      assert.ok(turn.replies.every(({ cardType }) => cardType === null));
    }
    assert.deepEqual((await vault(session.id, locked, deposit)).goals.map(({ id }) => id), [goal.id]);
  });

  await check('session language updates, persists and labels new chat messages', async () => {
    const session = await createSession('Smoke language');
    const before = await chat(session.id, 'I want to read ten pages today.');
    assertChatLanguage(before, 'en-IN');

    const path = sessionPath(session.id);
    const updated = await api(`${path}/language`, { preferredLanguage: 'hi-IN' });
    assert.equal(updated.id, session.id);
    assert.equal(updated.preferredLanguage, 'hi-IN');
    await api(`${path}/language`, { preferredLanguage: 'xx-IN' }, invalid);
    assert.equal((await api(path)).preferredLanguage, 'hi-IN');

    const after = await chat(session.id, 'I can read before dinner.');
    assertChatLanguage(after, 'hi-IN');
    const { messages } = await api(`${path}/state`);
    assert.equal(messages.find(({ id }) => id === before.userMessage.id)?.language, 'en-IN');
    assert.equal(messages.find(({ id }) => id === after.replies[0].id)?.language, 'hi-IN');
    await vault(session.id, locked, deposit);
  });

  await check('downscale unlocks ₹10, rolls over ₹10 and creates progress', async () => {
    const { session, goal, envelope } = await goalSession('downscale');
    const response = await chat(session.id, overloadMessage);
    const offer = card(response.replies, 'downscale');
    assert.equal(offer.goalId, goal.id);
    assert.equal(offer.envelopeId, envelope.id);
    assert.deepEqual([offer.unlockInr, offer.rolloverInr, offer.accepted], [10, 10, false]);
    await api(`${sessionPath(session.id)}/downscale/accept`, { envelopeId: envelope.id, accept: true });
    const accepted = await vault(session.id, locked, deposit);
    assert.equal(accepted.envelopes.find(({ id }) => id === envelope.id)?.downscaleAccepted, true);
    const proof = await submit(goal.id, await proofImage(11));
    const { submissionId } = card(proof.messages, 'proof_request', 'followup');
    const result = await followup(submissionId, goodAnswer);
    verified(result.messages, 10, 10);
    assert.deepEqual(balances(result.session), [190, 10, 0]);
    const state = await vault(session.id, [190, 10, 0], ['deposit', 'downscale_unlock', 'rollover']);
    envelopeStatus(state, envelope.id, 'partial_downscale');
    const rollover = state.ledger.find(({ type }) => type === 'rollover');
    assert.ok(state.envelopes.some((item) => item.kind === 'buffer' && item.amountInr === 10
      && item.status === 'locked' && item.id === rollover.envelopeId));
    assert.ok((await progress(session.id)).cards.some(({ goalId }) => goalId === goal.id));
  });

  await check('a ₹10 downscale offer shows ₹10 unlock and zero rollover', async () => {
    const { session, goal, envelope } = await goalSession('split downscale');
    await createGoal(session.id, 'Review a different chapter');
    const state = await vault(session.id, locked, deposit);
    assert.equal(state.envelopes.find(({ id }) => id === envelope.id)?.amountInr, 10);
    const { replies } = await chat(session.id, overloadMessage);
    const offer = card(replies, 'downscale');
    assert.equal(offer.goalId, goal.id);
    assert.equal(offer.envelopeId, envelope.id);
    assert.deepEqual([offer.unlockInr, offer.rolloverInr], [10, 0]);
    await vault(session.id, locked, deposit);
  });

  await check('fresh proof unlocks ₹20 and leaves the second goal unfunded', async () => {
    const { session, goal, envelope } = await goalSession('proof');
    const image = await proofImage(21, 'png');
    const proof = await submit(goal.id, image);
    const request = card(proof.messages, 'proof_request', 'followup');
    assert.ok(request.question.trim());
    await vault(session.id, locked, deposit);
    const result = await followup(request.submissionId, goodAnswer);
    verified(result.messages, 20);
    assert.deepEqual(balances(result.session), unlocked);
    envelopeStatus(await vault(session.id, unlocked, ['deposit', 'unlock']), envelope.id, 'unlocked');
    const matching = await progress(session.id, 'Summarize 10');
    assert.ok(matching.cards.some(({ goalId, extractedText }) => goalId === goal.id && extractedText.trim()));
    assert.deepEqual((await progress(session.id, 'irrelevant-search-86a2')).cards, []);

    const second = await createGoal(session.id, 'Summarize the next section');
    assert.equal(second.envelope, null);
    await api(`/goals/${second.goal.id}/proofs`, image, conflict);
    const after = await vault(session.id, unlocked, ['deposit', 'unlock']);
    assert.ok(after.goals.some(({ id }) => id === second.goal.id));
    assert.ok(after.envelopes.every(({ goalId }) => goalId !== second.goal.id));
    envelopeStatus(after, envelope.id, 'unlocked');
  });

  await check('duplicate proof is rejected on a second funded goal', async () => {
    const { session, goal, envelope } = await goalSession('duplicate');
    const second = await createGoal(session.id, 'Summarize the next section');
    assert.equal(second.envelope?.amountInr, 10);
    const before = await vault(session.id, locked, deposit);
    envelopeStatus(before, envelope.id, 'locked');
    envelopeStatus(before, second.envelope.id, 'locked');
    const image = await proofImage(22);
    const first = await submit(goal.id, image);
    card(first.messages, 'proof_request', 'followup');
    const reused = await submit(second.goal.id, image);
    duplicate(reused.messages);
    assert.deepEqual(balances(reused.session), locked);
    const after = await vault(session.id, locked, deposit);
    envelopeStatus(after, envelope.id, 'locked');
    envelopeStatus(after, second.envelope.id, 'locked');
  });

  if (provider === 'mock') {
    for (const useOriginal of [false, true]) {
      await check(useOriginal ? 'reused retake is rejected without unlocking' : 'fresh retake verifies after borderline follow-up', async () => {
        const { session, goal, envelope } = await goalSession('retake');
        const original = await proofImage(31);
        const proof = await submit(goal.id, original);
        const { submissionId } = card(proof.messages, 'proof_request', 'followup');
        const borderline = await followup(submissionId, 'idk');
        const result = card(borderline.messages, 'verification_result');
        assert.deepEqual([result.verdict, result.confidence, result.unlockedInr], ['held', 75, 0]);
        assertProofRetry(borderline.messages, submissionId, true);
        envelopeStatus(await vault(session.id, locked, deposit), envelope.id, 'locked');

        const afterRetake = await retake(submissionId, useOriginal ? original : await proofImage(32, 'png'));
        if (useOriginal) {
          duplicate(afterRetake.messages);
          envelopeStatus(await vault(session.id, locked, deposit), envelope.id, 'locked');
        } else {
          verified(afterRetake.messages, 20);
          envelopeStatus(await vault(session.id, unlocked, ['deposit', 'unlock']), envelope.id, 'unlocked');
        }
      });
    }

    await check('one retake per envelope, while reserved and after use', async () => {
      const { session, goal, envelope } = await goalSession('retake cap');
      const original = await proofImage(41);
      const first = await submit(goal.id, original);
      const { submissionId } = card(first.messages, 'proof_request', 'followup');
      const held = await followup(submissionId, 'idk');
      assertProofRetry(held.messages, submissionId, true);

      for (const seed of [42, 43]) {
        const another = await submit(goal.id, await proofImage(seed));
        const pending = card(another.messages, 'proof_request', 'followup');
        const answer = await followup(pending.submissionId, 'idk');
        const result = card(answer.messages, 'verification_result');
        assert.deepEqual([result.verdict, result.confidence, result.unlockedInr], ['held', 75, 0]);
        assertProofRetry(answer.messages, pending.submissionId, false);
        if (seed === 42) {
          const consumed = await retake(submissionId, original);
          duplicate(consumed.messages);
        }
      }
      envelopeStatus(await vault(session.id, locked, deposit), envelope.id, 'locked');
    });
  } else {
    console.log('SKIP mock-specific retake fixtures on live provider');
  }

  await check('first-step text returns steps and WAV audio', async () => {
    const session = await createSession('Smoke first step');
    const { messages } = await api(`${sessionPath(session.id)}/first-step`, {
      text: 'Plants use sunlight to make sugars. Chlorophyll absorbs light.', goalTitle: 'Study photosynthesis', language: 'en-IN',
    });
    const plan = card(messages, 'first_step');
    assert.ok(plan.steps.length && plan.briefScript.trim());
    await wav(plan.audioUrl);
    await vault(session.id, locked, deposit);
  });

  await check('first-step accepts a PNG and serves WAV audio', async () => {
    const session = await createSession('Smoke first-step image');
    const png = await proofImage(51, 'png');
    const { messages } = await api(`${sessionPath(session.id)}/first-step`, {
      pdfBase64: png.imageBase64, mimeType: png.mimeType, goalTitle: 'Review notebook notes',
    });
    const plan = card(messages, 'first_step');
    assert.ok(plan.steps.length && plan.briefScript.trim());
    await wav(plan.audioUrl);
    await vault(session.id, locked, deposit);
  });

  await check('speech, transcription and two translations', async () => {
    const session = await createSession('Smoke voice');
    const speech = await api('/voice/speak', { text: 'पहला पन्ना खोलिए।', language: 'hi-IN' });
    const audio = await wav(speech.audioUrl);
    const transcript = await api(`${sessionPath(session.id)}/voice/transcribe`, {
      audioBase64: (provider === 'mock' ? Buffer.from('mock microphone bytes') : audio).toString('base64'),
      mimeType: 'audio/wav', language: 'hi-IN',
    });
    assert.ok(transcript.transcript.trim());
    const { translations } = await api('/translate', {
      texts: ['Open the first page.', 'Read the title.'], targetLanguage: 'hi-IN', sourceLanguage: 'en-IN',
    });
    assert.equal(translations.length, 2);
    assert.ok(translations.every((text) => typeof text === 'string' && text.trim()));
    await vault(session.id, locked, deposit);
  });

  await check('404 and 400 error envelopes, including invalid languages', async () => {
    const session = await createSession('Smoke validation');
    await api(sessionPath(absentId), undefined, { status: 404, code: 'SESSION_NOT_FOUND' });
    await api(`${sessionPath(session.id)}/chat`, { text: '' }, invalid);
    for (const preferredLanguage of ['', 'xx-IN']) {
      await api('/sessions', { preferredLanguage }, invalid);
    }
    await api(`${sessionPath(session.id)}/voice/transcribe`, {
      audioBase64: Buffer.from('mock microphone bytes').toString('base64'), mimeType: 'audio/wav', language: 'xx-IN',
    }, invalid);
    await vault(session.id, locked, deposit);
  });
}

console.log(`Smoke (${provider ?? 'unavailable'}): ${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
