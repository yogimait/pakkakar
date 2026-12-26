import assert from 'node:assert/strict';
import {
  absentId, api, assertVault, balances, card, chat, createGoal, createSession, envelopeStatus,
  followup, goodAnswer, progress, proofImage, providerLabel, retake, sessionPath, submit, vault, wav,
} from '../evals/harness.mjs';

const deposit = ['deposit'];
const locked = [200, 0, 0];
const unlocked = [180, 20, 0];
const invalid = { status: 400, code: 'VALIDATION_FAILED' };
const conflict = { status: 409, code: 'INVALID_STATE' };
const overloadMessage = 'Kal exam hai, 10 page nahi ho payenge. Bahut pressure hai.';
const presetKeys = ['fake_recycled_rejected', 'genuine_excuse_downscale', 'pdf_first_step', 'valid_handwritten_unlock'];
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
  assert.ok(result.confidence >= 85);
}

function duplicate(messages) {
  const result = card(messages, 'verification_result');
  assert.equal(result.verdict, 'rejected');
  assert.equal(result.confidence, 0);
  assert.equal(result.steps.find(({ key }) => key === 'dhash')?.status, 'failed');
  assert.equal(result.unlockedInr, 0);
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

  await check('three chat turns diagnose and create a goal', async () => {
    const session = await createSession('Smoke onboarding');
    const first = await chat(session.id, 'I want to read 10 pages today.');
    const second = await chat(session.id, 'Too much pressure makes it hard to start.');
    assert.ok([...first.replies, ...second.replies].every(({ cardType }) => cardType !== 'diagnosis'));
    const third = await chat(session.id, 'I can read chapter one before dinner.');
    card(third.replies, 'diagnosis');
    assert.equal(third.session.onboardingComplete, true);
    const state = await vault(session.id, locked, deposit);
    assert.equal(state.goals.length, 1);
    assert.ok(state.envelopes.some((item) => item.kind === 'daily' && item.status === 'locked'
      && item.amountInr === 20 && item.goalId === state.goals[0].id));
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
        assert.equal(result.verdict, 'clarify');
        assert.ok(result.confidence >= 60 && result.confidence <= 84);
        const request = card(borderline.messages, 'proof_request', 'retake');
        assert.equal(request.submissionId, submissionId);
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
      const clarified = await followup(submissionId, 'idk');
      card(clarified.messages, 'proof_request', 'retake');

      for (const seed of [42, 43]) {
        const another = await submit(goal.id, await proofImage(seed));
        const pending = card(another.messages, 'proof_request', 'followup');
        const answer = await followup(pending.submissionId, 'idk');
        assert.equal(card(answer.messages, 'verification_result').verdict, 'rejected');
        assert.ok(answer.messages.every(({ cardType }) => cardType !== 'proof_request'));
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

  await check('demo preset index contains four exact keys', async () => {
    const { presets } = await api('/demo/presets');
    assert.deepEqual(presets.map(({ key }) => key).sort(), presetKeys);
  });

  const presetSessions = new Set();
  for (const key of presetKeys) {
    await check(`demo preset ${key}`, async () => {
      const { session, messages, vault: initial } = await api(`/demo/presets/${key}`, {});
      assert.ok(session.id && Array.isArray(messages) && messages.length > 0);
      assert.ok(!presetSessions.has(session.id), 'Demo presets must return distinct sessions');
      presetSessions.add(session.id);
      assert.equal(initial.session.id, session.id);
      assert.deepEqual(balances(initial.session), balances(session));
      const isVerified = key === 'valid_handwritten_unlock';
      const expectedBalances = isVerified ? unlocked : locked;
      const expectedTypes = isVerified ? ['deposit', 'unlock'] : deposit;
      assertVault(initial, expectedBalances, expectedTypes);
      await vault(session.id, expectedBalances, expectedTypes);
      if (isVerified) {
        verified(messages, 20);
        assert.ok((await progress(session.id)).cards.some(({ extractedText }) => extractedText.trim()));
      } else if (key === 'fake_recycled_rejected') {
        assert.equal(card(messages, 'verification_result').verdict, 'rejected');
      } else if (key === 'pdf_first_step') {
        await wav(card(messages, 'first_step').audioUrl);
      } else {
        card(messages, 'downscale');
      }
    });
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
    await api('/demo/presets/missing-preset', {}, { status: 404 });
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
