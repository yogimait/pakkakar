import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import {
  acceptedPracticality, assertProofRetry, assertVault, balances, card, envelopeStatus, goodAnswer, proofImage, proofThreshold,
} from './harness.mjs';

const base = 'http://localhost:4010';
const invalid = { status: 400, code: 'VALIDATION_FAILED' };
const conflict = { status: 409, code: 'INVALID_STATE' };
const locked = [200, 0, 0];
const envelopeStatuses = ['locked', 'unlocked', 'partial_downscale', 'forfeited', 'rolled_over'];
const exam = 'Kal exam hai, 10 page nahi ho payenge. Bahut pressure hai.';
const cases = [];
let evidence;
let sessions;

function brief(value) {
  if (typeof value === 'string' && value.length > 3200) return { characters: value.length, prefix: value.slice(0, 50) };
  if (value && typeof value === 'object' && !Array.isArray(value) && typeof value.imageBase64 === 'string') {
    return { ...value, imageBase64: { characters: value.imageBase64.length } };
  }
  const json = JSON.stringify(value);
  return json && json.length > 4200 ? { characters: json.length, prefix: json.slice(0, 1000) } : value;
}

async function request(path, body, { method, raw, headers = {}, status, code } = {}) {
  method ??= body === undefined && raw === undefined ? 'GET' : 'POST';
  const payload = raw ?? (body === undefined ? undefined : JSON.stringify(body));
  const response = await fetch(new URL(path === '/health' ? path : `/api/v1${path}`, base), {
    method, body: payload, headers: { ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    redirect: 'error', signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  let result;
  try { result = JSON.parse(text); } catch { result = text; }
  const allowOrigin = response.headers.get('access-control-allow-origin');
  const entry = { method, path, headers, body: brief(raw ?? body), status: response.status, allowOrigin, response: brief(result) };
  evidence?.requests.push(entry);
  assert.ok(response.status < 500, `${method} ${path} returned ${response.status}`);
  const expected = status === undefined ? (method === 'POST' ? [200, 201] : [200]) : [status].flat();
  assert.ok(expected.includes(response.status), `${method} ${path}: expected ${expected.join('/')}, got ${response.status}`);
  if (method === 'OPTIONS') return entry;

  assert.match(response.headers.get('content-type') ?? '', /application\/json/i);
  assert.equal(result.statusCode, response.status);
  if (response.ok) {
    assert.equal(result.status, true);
    assert.ok(Object.hasOwn(result, 'data') && !Object.hasOwn(result, 'error'));
    return result.data;
  }
  assert.equal(result.status, false);
  assert.ok(result.message?.trim() && !Object.hasOwn(result, 'data'));
  assert.match(result.error?.code ?? '', /^[A-Z][A-Z0-9_]+$/);
  if (code) assert.equal(result.error.code, code);
  return result;
}

function checked(value, expected, types) {
  assertVault(value, expected, types);
  for (const envelope of value.envelopes) {
    assert.ok(envelopeStatuses.includes(envelope.status), `Unexpected envelope status ${envelope.status}`);
    assert.ok(['daily', 'buffer'].includes(envelope.kind));
    assert.ok(Number.isInteger(envelope.amountInr) && envelope.amountInr > 0, `Invalid funding on ${envelope.id}`);
  }
  return value;
}

async function create(body = {}) {
  const session = await request('/sessions', { name: 'Edge E2E', preferredLanguage: 'en-IN', ...body });
  sessions.add(session.id);
  await vault(session, locked, ['deposit']);
  return session;
}

const sessionPath = (session) => `/sessions/${session.id}`;
const vault = async (session, expected, types) => checked(await request(`${sessionPath(session)}/vault`), expected, types);
const state = (session) => request(`${sessionPath(session)}/state`);
const checklist = (session) => request(`${sessionPath(session)}/checklist`);
const workspaces = (ownerId) => request(`/workspaces?ownerId=${encodeURIComponent(ownerId)}`);
const goal = (session, title = 'Summarize 10 study pages') => request(`${sessionPath(session)}/goals`, { title, category: 'study' });
const chat = (session, text, options) => request(`${sessionPath(session)}/chat`, { text }, options);
const decide = (session, envelopeId, accept, options) => request(`${sessionPath(session)}/downscale/accept`, { envelopeId, accept }, options);
const submit = (goalId, image, options) => request(`/goals/${goalId}/proofs`, image, options);
const answer = (proofId, answerText, options) => request(`/proofs/${proofId}/followup`, { answerText }, options);
const retake = (proofId, image, options) => request(`/proofs/${proofId}/retake`, image, options);
const progress = (session, query = '') => request(`${sessionPath(session)}/progress?q=${encodeURIComponent(query)}`);

async function onboard(session, firstTurn = 'I want to review algebra for 20 minutes a day for 10 days.') {
  assert.equal((await chat(session, firstTurn)).session.onboardingTurns, 1);
  assert.equal((await chat(session, 'I can study before dinner.')).session.onboardingTurns, 2);
  return chat(session, 'My phone distracts me when I start.');
}

async function assertChecklist(session, status) {
  const view = await checklist(session);
  const snapshot = await state(session);
  assert.deepEqual(snapshot.checklist, view.items);
  assert.equal(snapshot.cutoffAt, view.cutoffAt);
  assert.equal(new Date(view.cutoffAt).toISOString(), view.cutoffAt);
  assert.ok(view.total > 0);
  assert.equal(view.total, view.items.length);
  assert.equal(view.done, status === 'verified' ? view.total : 0);
  assert.equal(new Set(view.items.map(({ id }) => id)).size, view.total);
  for (const item of view.items) {
    assert.equal(item.sessionId, session.id);
    assert.equal(item.status, status);
    assert.ok(item.id && item.title?.trim() && item.proofRequirement?.trim());
    assert.ok(Number.isInteger(item.dayNumber) && item.dayNumber > 0);
    assert.ok(Number.isInteger(item.orderIndex) && item.orderIndex >= 0);
    assert.match(item.dateIst, /^\d{4}-\d{2}-\d{2}$/);
  }
  return view;
}

async function fixture(count = 1, options = {}) {
  const session = await create(options);
  const goals = [];
  for (let index = 0; index < count; index++) goals.push(await goal(session, `Summarize 10 study pages ${index + 1}`));
  return { session, goals, ...goals[0] };
}

async function pending(goalId, image) {
  const { messages } = await submit(goalId, image);
  const proof = card(messages, 'proof_request', 'followup');
  assert.ok(proof.question?.trim());
  return proof.submissionId;
}

function verdict(response, label, amount = 0, rollover = 0) {
  const result = card(response.messages, 'verification_result');
  assert.deepEqual([result.verdict, result.unlockedInr, result.rolledOverInr], [label, amount, rollover]);
  return result;
}

function duplicate(response) {
  const result = verdict(response, 'rejected');
  assert.equal(result.confidence, 0);
  assert.equal(result.steps.find(({ key }) => key === 'dhash')?.status, 'failed');
  return result;
}

function unchanged(before, after) {
  assert.deepEqual(balances(after.session), balances(before.session));
  assert.deepEqual(after.ledger, before.ledger);
}

function add(id, priority, name, run) {
  cases.push({ id, priority, name, run });
}

add('H01', 'P0', 'Unknown route, unsupported method and malformed JSON', async () => {
  await request('/edge-route-does-not-exist', undefined, { status: 404, code: 'NOT_FOUND' });
  await request('/sessions', undefined, { method: 'PUT', status: [404, 405] });
  await request('/sessions', undefined, { raw: '{"name":', ...invalid });
});

add('H02', 'P1', '26 MiB JSON returns a 413 error envelope', async () => {
  const raw = JSON.stringify({ name: 'a'.repeat(26 * 1024 * 1024) });
  evidence.notes.push(`Payload is JSON name containing ${26 * 1024 * 1024} ASCII a characters (${Buffer.byteLength(raw)} bytes total).`);
  await request('/sessions', undefined, { raw, status: 413, code: 'PAYLOAD_TOO_LARGE' });
});

add('H03', 'P0', 'Unexpected nested fields are inert and malformed IDs fail safely', async () => {
  const extra = JSON.parse('{"__proto__":{"edgeSentinel":true},"constructor":{"edgeSentinel":true},"nested":{"edgeSentinel":true},"vaultUnlockedInr":200}');
  const session = await create(extra);
  for (const key of ['edgeSentinel', 'nested', '__proto__', 'constructor']) assert.ok(!Object.hasOwn(session, key));
  await request(`/sessions/${encodeURIComponent('unsupported [edge id]')}`, undefined, { status: 404, code: 'SESSION_NOT_FOUND' });
  await request(`/goals/${encodeURIComponent('unsupported [goal id]')}/proofs`, await proofImage(9), { status: 404, code: 'GOAL_NOT_FOUND' });
  await vault(session, locked, ['deposit']);
});

add('S06', 'P0', 'Invalid and blank language updates preserve an existing preference', async () => {
  const session = await create({ preferredLanguage: 'pa-IN' });
  for (const preferredLanguage of ['zz-IN', '']) {
    await request(`${sessionPath(session)}/language`, { preferredLanguage }, invalid);
    assert.equal((await request(sessionPath(session))).preferredLanguage, 'pa-IN');
  }
});

add('S07', 'P2', 'Session name accepts 80 characters and rejects 81', async () => {
  const name = 'n'.repeat(80);
  assert.equal((await create({ name })).name, name);
  await request('/sessions', { name: `${name}n` }, invalid);
});

add('H04', 'P0', 'CORS grants the local web origin and omits permission for a denied origin', async () => {
  const allowed = 'http://localhost:3100';
  const preflight = (origin, status) => request('/sessions', undefined, {
    method: 'OPTIONS', status, headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' },
  });
  assert.equal((await preflight(allowed, 204)).allowOrigin, allowed);
  assert.equal((await preflight('https://edge.invalid', [200, 204, 403, 404, 405])).allowOrigin, null);
});

add('C05', 'P0', 'Gibberish, emoji and numbers do not advance onboarding', async () => {
  const session = await create();
  for (const text of ['asdkjh qweqwe zxcv', '\u{1F642}\u{1F642}', '1234567890']) {
    const reply = await chat(session, text);
    assert.ok(reply.replies.length && reply.replies.every(({ cardType, text }) => cardType === null && text.trim()));
    assert.equal(reply.session.onboardingComplete, false);
    assert.deepEqual((await state(session)).goals, []);
  }
  for (const text of ['I want to read 10 pages today.', 'I can read before dinner.']) {
    assert.equal((await chat(session, text)).session.onboardingComplete, false);
  }
  const finished = await chat(session, 'The first page is hard to start. I can spend 30 minutes daily for 10 days.');
  card(finished.replies, 'diagnosis');
  acceptedPracticality(finished.replies);
  assert.equal(finished.session.onboardingComplete, true);
  assert.equal((await state(session)).goals.length, 1);
  await vault(session, locked, ['deposit']);
});

add('C06', 'P1', 'Whitespace and chat length boundaries', async () => {
  const session = await create();
  const phrase = 'I want to read ten pages today. ';
  const exact = phrase.repeat(65).slice(0, 1999) + 'a';
  await chat(session, '   ', invalid);
  await chat(session, `${exact}a`, invalid);
  assert.deepEqual((await state(session)).messages, []);
  const reply = await chat(session, exact);
  assert.equal(reply.userMessage.text, exact);
  assert.equal(reply.session.onboardingComplete, false);
});

add('C07', 'P1', 'Hinglish onboarding preserves mixed-script input', async () => {
  const session = await create({ preferredLanguage: 'hi-IN' });
  const turns = ['आज I want to read ten pages.', 'Shaam ko I can read for 30 minutes daily for 10 days.', 'Phone distract karta hai when I start.'];
  for (const [index, text] of turns.entries()) {
    const reply = await chat(session, text);
    assert.equal(reply.userMessage.text, text);
    assert.equal(reply.userMessage.language, 'hi-IN');
    assert.equal(reply.session.onboardingComplete, index === 2);
    if (index === 2) {
      card(reply.replies, 'diagnosis');
      acceptedPracticality(reply.replies);
    }
  }
  assert.equal((await state(session)).goals.length, 1);
  evidence.notes.push('Mock language metadata and intent only. Mock translations can pass English through.');
});

add('C08', 'P1', 'Off-topic and rude chat receive calm replies without side effects', async () => {
  const { session, goal: activeGoal } = await fixture();
  for (const text of ['What color is the sky?', 'You are a stupid helper.']) {
    const { replies } = await chat(session, text);
    assert.ok(replies.length && replies.every((message) => message.cardType === null && message.text.trim()));
    assert.doesNotMatch(replies.map((message) => message.text).join(' '), /stupid|idiot/i);
  }
  assert.deepEqual((await state(session)).goals.map(({ id }) => id), [activeGoal.id]);
  await vault(session, locked, ['deposit']);
});

add('C09', 'P0', 'Goal and unlocked amount replies reflect persisted vault data', async () => {
  const session = await create();
  const { goal: activeGoal } = await goal(session, 'Review algebra notebook');
  const proofHelp = await chat(session, 'What proof do you want?');
  assert.equal(proofHelp.replies.map(({ text }) => text).join(' '), `Proof needed: ${activeGoal.proofRule}`);
  const proofId = await pending(activeGoal.id, await proofImage(15));
  verdict(await answer(proofId, goodAnswer), 'verified', 20);
  const snapshot = await vault(session, [180, 20, 0], ['deposit', 'unlock']);
  const titles = (await chat(session, 'What are my current goals?')).replies.map(({ text }) => text).join(' ');
  const amounts = (await chat(session, 'How much did I unlock today?')).replies.map(({ text }) => text).join(' ');
  unchanged(snapshot, await vault(session, [180, 20, 0], ['deposit', 'unlock']));
  assert.deepEqual([titles.toLowerCase().includes(activeGoal.title.toLowerCase()), /(?:₹\s*20|\b20\s*(?:rupees|inr)\b)/i.test(amounts)],
    [true, true], 'Replies must identify the actual goal and ₹20 unlocked');
});

add('C10', 'P1', 'Stuck intent wins over overload and returns three steps', async () => {
  const { session, goal: activeGoal } = await fixture();
  const { replies } = await chat(session, 'I am stuck and feel too much pressure to begin.');
  const plan = card(replies, 'first_step');
  assert.equal(plan.goalTitle, activeGoal.title);
  assert.equal(plan.steps.length, 3);
  assert.ok(plan.steps.every(({ title, minutes }) => title.trim() && minutes > 0));
  assert.ok(replies.every(({ cardType }) => cardType !== 'downscale'));
  await vault(session, locked, ['deposit']);
});

add('C12', 'P0', 'Exam, fever and travel offer downscale without moving funds', async () => {
  for (const text of [exam, 'I have a fever and need to rest.', 'My trip changed and I have to travel all evening.']) {
    const { session, goal: activeGoal, envelope } = await fixture();
    const offer = card((await chat(session, text)).replies, 'downscale');
    assert.deepEqual([offer.goalId, offer.envelopeId, offer.accepted], [activeGoal.id, envelope.id, false]);
    await vault(session, locked, ['deposit']);
  }
});

add('C13', 'P0', 'Avoidance never offers downscale', async () => {
  const { session } = await fixture();
  for (const text of ['I feel lazy today.', 'I feel bored today.', 'I want to keep scrolling reels.', 'Baad me karunga.']) {
    const { replies } = await chat(session, text);
    assert.ok(replies.length && replies.every(({ cardType }) => cardType !== 'downscale'));
  }
  await vault(session, locked, ['deposit']);
});

add('C14', 'P1', 'Suggestions contain up to three strings and can be sent as text', async () => {
  const session = await create();
  const start = await chat(session, 'I want to read ten pages today.');
  const suggestion = start.replies.flatMap(({ suggestions }) => suggestions)[0];
  assert.ok(typeof suggestion === 'string' && suggestion.trim());
  const follow = await chat(session, suggestion);
  assert.equal(follow.userMessage.text, suggestion);
  const { messages } = await state(session);
  assert.equal(messages.filter(({ role, text }) => role === 'user' && text === suggestion).length, 1);
  for (const message of messages) {
    assert.ok(Array.isArray(message.suggestions) && message.suggestions.length <= 3);
    assert.ok(message.suggestions.every((text) => typeof text === 'string' && text.trim()));
  }
});

add('C15', 'P0', 'Concurrent third turns complete exactly one onboarding plan', async () => {
  const session = await create();
  assert.equal((await chat(session, 'I want to study algebra every day.')).session.onboardingTurns, 1);
  assert.equal((await chat(session, 'My phone distracts me when I start.')).session.onboardingTurns, 2);
  const before = await vault(session, locked, ['deposit']);
  assert.deepEqual([before.goals, before.envelopes], [[], []]);
  assert.deepEqual((await state(session)).checklist, []);

  const results = await Promise.allSettled([
    chat(session, 'I can spend 20 minutes before dinner for 10 days.', { status: [200, 201, 409] }),
    chat(session, 'I have 20 minutes each evening for the next 10 days.', { status: [200, 201, 409] }),
  ]);
  const responses = results.map((result) => {
    if (result.status === 'rejected') throw result.reason;
    return result.value;
  });
  const rejected = responses.filter(({ status }) => status === false);
  assert.equal(rejected.length, 1, 'Expected exactly one successful response and one HTTP 409');
  assert.deepEqual([rejected[0].statusCode, rejected[0].error.code], [409, conflict.code]);
  const { replies } = responses.find(({ status }) => status !== false);
  card(replies, 'diagnosis');
  const plan = acceptedPracticality(replies);

  const after = await vault(session, locked, ['deposit']);
  unchanged(before, after);
  assert.deepEqual([after.session.onboardingTurns, after.session.onboardingComplete], [3, true]);
  assert.equal(after.goals.length, 1);
  assert.deepEqual(after.envelopes.map(({ goalId, kind, status, amountInr }) => [goalId, kind, status, amountInr]),
    [[after.goals[0].id, 'daily', 'locked', 20]]);
  const view = await assertChecklist(session, 'pending');
  assert.deepEqual(view.items.map(({ title, proofRequirement }) => ({ title, proofRequirement })), plan.todayItems);
  const { messages } = await state(session);
  for (const type of ['diagnosis', 'practicality']) {
    assert.deepEqual(messages.filter(({ cardType }) => cardType === type).map(({ id }) => id),
      replies.filter(({ cardType }) => cardType === type).map(({ id }) => id));
  }
});

add('C16', 'P0', 'Onboarding asks for missing daily minutes before funding a 14-day plan', async () => {
  const session = await create();
  await chat(session, 'I want to study algebra for two weeks.');
  await chat(session, 'I get distracted by my phone.');
  const waiting = await chat(session, 'I can study before dinner.');
  assert.deepEqual([waiting.session.onboardingTurns, waiting.session.onboardingComplete, waiting.session.practicalityScore], [2, false, null]);
  assert.ok(waiting.replies.every(({ cardType }) => cardType === null));
  const question = waiting.replies.map(({ text }) => text).join(' ');
  assert.match(question, /how many minutes/i);
  assert.doesNotMatch(question, /\b(?:days|weeks|months)\b/i);
  const before = await vault(session, locked, ['deposit']);
  assert.deepEqual([before.goals, before.envelopes, (await state(session)).checklist], [[], [], []]);

  const finished = await chat(session, 'I can give 25 minutes daily.');
  const plan = acceptedPracticality(finished.replies);
  assert.deepEqual([plan.timeframeDays, plan.dailyMinutes, plan.totalDays], [14, 25, 14]);
  assert.deepEqual([finished.session.onboardingComplete, finished.session.durationDays, finished.session.dailyBudgetInr], [true, 14, 14]);
  const after = await vault(session, locked, ['deposit']);
  assert.equal(after.goals.length, 1);
  assert.deepEqual(after.envelopes.map(({ goalId, amountInr, status }) => [goalId, amountInr, status]),
    [[after.goals[0].id, 14, 'locked']]);
  await assertChecklist(session, 'pending');
});

add('W01', 'P0', 'Two workspaces share an owner wallet and keep goals and onboarding isolated', async () => {
  const ownerId = randomUUID();
  const first = await create({ ownerId, name: 'Edge algebra' });
  const second = await create({ ownerId, name: 'Edge reading' });
  assert.equal(first.ownerId, ownerId);
  assert.equal(second.ownerId, ownerId);
  const initial = await workspaces(ownerId);
  assert.equal(initial.ownerId, ownerId);
  assert.deepEqual(initial.wallet, { allocatedInr: 400, lockedInr: 400, unlockedInr: 0, forfeitedInr: 0 });
  assert.deepEqual(initial.workspaces.map(({ id }) => id).sort(), [first.id, second.id].sort());
  assert.ok(initial.workspaces.every(({ status, onboardingComplete }) => status === 'onboarding' && !onboardingComplete));
  assert.deepEqual((await workspaces(randomUUID())).workspaces, []);

  const before = await state(second);
  await chat(first, 'I want to review algebra every day for 10 days.');
  await chat(first, 'I can spend 10 hours daily.');
  const ambitious = await chat(first, 'My phone distracts me when I start.');
  assert.equal(card(ambitious.replies, 'practicality').verdict, 'rejected');
  const turn = await chat(first, 'I will try a smaller target.');
  card(turn.replies, 'diagnosis');
  const plan = acceptedPracticality(turn.replies);
  assert.deepEqual([plan.timeframeDays, plan.dailyMinutes], [10, 20]);
  assert.equal(turn.session.onboardingComplete, true);
  const { goals } = await state(first);
  assert.equal(goals.length, 1);
  assert.match(goals[0].title, /algebra/i);
  assert.equal(goals[0].category, 'study');
  const initialChecklist = await assertChecklist(first, 'pending');
  const changed = await chat(first, 'Change my goal to tidy my desk every day.');
  const { goals: revised, session: revisedSession } = await state(first);
  assert.deepEqual(revised.map(({ id }) => id), [goals[0].id]);
  const revisedGoal = revised[0];
  assert.match(revisedGoal.title, /tidy my desk/i);
  assert.equal(revisedGoal.category, 'cleaning');
  assert.match(revisedGoal.proofRule, /fresh photo.*grounded question/i);
  assert.equal(revisedSession.practicalityScore, changed.session.practicalityScore);
  assert.ok(revisedSession.practicalityScore >= 50 && revisedSession.practicalityScore <= 100);
  assert.notEqual(revisedSession.practicalityScore, plan.score);
  assert.equal(revisedSession.planSummary, changed.session.planSummary);
  assert.ok(revisedSession.planSummary.includes(revisedGoal.title));
  assert.notEqual(revisedSession.planSummary, plan.summary);
  const revisedChecklist = await assertChecklist(first, 'pending');
  assert.ok(revisedChecklist.items.every(({ id, title }) =>
    !initialChecklist.items.some((item) => item.id === id) && title.includes(revisedGoal.title)));
  assert.ok(revisedChecklist.items.some(({ proofRequirement }) => proofRequirement === revisedGoal.proofRule));
  const help = await chat(first, 'What proof do you want?');
  assert.equal(help.replies.map(({ text }) => text).join(' '), `Proof needed: ${revisedGoal.proofRule}`);
  assert.deepEqual(await state(second), before);
  const current = await workspaces(ownerId);
  assert.deepEqual(current.wallet, initial.wallet);
  const active = current.workspaces.find(({ id }) => id === first.id);
  assert.deepEqual([active.title, active.category, active.status, active.onboardingComplete],
    [revisedGoal.title, revisedGoal.category, 'active', true]);
  assert.deepEqual([active.practicalityScore, active.planSummary, active.todayChecklistDone, active.todayChecklistTotal],
    [revisedSession.practicalityScore, revisedSession.planSummary, revisedChecklist.done, revisedChecklist.total]);
  assert.deepEqual(current.workspaces.find(({ id }) => id === second.id), initial.workspaces.find(({ id }) => id === second.id));
});

add('W02', 'P0', 'Rejected practicality leaves an empty workspace and revised goal creates a checklist', async () => {
  const session = await create({ ownerId: randomUUID() });
  const rejected = await onboard(session, 'I want to read 1000 pages overnight in 1 day, for 25 minutes.');
  const plan = card(rejected.replies, 'practicality');
  assert.equal(plan.verdict, 'rejected');
  assert.ok(plan.score >= 0 && plan.score < 50);
  assert.ok(plan.counterProposal?.trim());
  assert.equal(rejected.session.onboardingComplete, false);
  const snapshot = await vault(session, locked, ['deposit']);
  assert.deepEqual([snapshot.goals, snapshot.envelopes, (await state(session)).checklist], [[], [], []]);
  const empty = await checklist(session);
  assert.deepEqual([empty.items, empty.done, empty.total], [[], 0, 0]);

  const revised = await chat(session, 'I want to read 5 pages each day for 10 days and spend 20 minutes daily.');
  card(revised.replies, 'diagnosis');
  const accepted = acceptedPracticality(revised.replies);
  assert.equal(revised.session.onboardingComplete, true);
  const after = await vault(session, locked, ['deposit']);
  assert.equal(after.goals.length, 1);
  assert.match(after.goals[0].title, /5 pages/i);
  assert.deepEqual(after.envelopes.map(({ goalId, amountInr, status }) => [goalId, amountInr, status]),
    [[after.goals[0].id, 20, 'locked']]);
  const pendingView = await assertChecklist(session, 'pending');
  assert.deepEqual(pendingView.items.map(({ title, proofRequirement }) => ({ title, proofRequirement })), accepted.todayItems);
});

add('W03', 'P0', 'Checklist tracks held proof and workspace rollup reflects retake settlement', async () => {
  const ownerId = randomUUID();
  const session = await create({ ownerId });
  const other = await create({ ownerId });
  acceptedPracticality((await onboard(session)).replies);
  const { goals: [activeGoal] } = await state(session);
  const before = await assertChecklist(session, 'pending');
  const proofId = await pending(activeGoal.id, await proofImage(81));
  await assertChecklist(session, 'verifying');
  const response = await answer(proofId, 'idk');
  assert.equal(verdict(response, 'held').confidence, 75);
  assertProofRetry(response.messages, proofId, true);
  const held = await assertChecklist(session, 'held');
  assert.deepEqual(held.items.map(({ id }) => id), before.items.map(({ id }) => id));
  const beforeRetake = await workspaces(ownerId);
  assert.deepEqual(beforeRetake.wallet, { allocatedInr: 400, lockedInr: 400, unlockedInr: 0, forfeitedInr: 0 });
  assert.equal(beforeRetake.workspaces.find(({ id }) => id === session.id).todayChecklistDone, 0);
  const settled = verdict(await retake(proofId, await proofImage(82)), 'verified', 20);
  assert.ok(settled.confidence >= proofThreshold);
  const verified = await assertChecklist(session, 'verified');
  assert.deepEqual(verified.items.map(({ id }) => id), before.items.map(({ id }) => id));
  const rollup = await workspaces(ownerId);
  assert.deepEqual(rollup.wallet, { allocatedInr: 400, lockedInr: 380, unlockedInr: 20, forfeitedInr: 0 });
  const active = rollup.workspaces.find(({ id }) => id === session.id);
  assert.deepEqual(
    [active.todayChecklistDone, active.todayChecklistTotal, active.todayEnvelopeAmountInr, active.todayEnvelopeStatus, active.nextCutoffAt],
    [verified.done, verified.total, 20, 'unlocked', verified.cutoffAt],
  );
  assert.deepEqual([active.vaultLockedInr, active.vaultUnlockedInr, active.vaultForfeitedInr], [180, 20, 0]);
  assert.deepEqual(rollup.workspaces.find(({ id }) => id === other.id), beforeRetake.workspaces.find(({ id }) => id === other.id));
  await vault(session, [180, 20, 0], ['deposit', 'unlock']);
});

add('W04', 'P1', 'Claimed workspace keeps its goal and checklist through a language switch', async () => {
  const ownerId = randomUUID();
  const session = await create();
  assert.equal(session.ownerId, null);
  acceptedPracticality((await onboard(session)).replies);
  const claimed = await request('/workspaces/claim', { sessionId: session.id, ownerId });
  assert.equal(claimed.ownerId, ownerId);
  assert.deepEqual(claimed.workspaces.map(({ id }) => id), [session.id]);
  assert.deepEqual(claimed.wallet, { allocatedInr: 200, lockedInr: 200, unlockedInr: 0, forfeitedInr: 0 });
  const before = await state(session);
  const beforeChecklist = await assertChecklist(session, 'pending');
  const updated = await request(`${sessionPath(session)}/language`, { preferredLanguage: 'hi-IN' });
  assert.deepEqual([updated.id, updated.ownerId, updated.preferredLanguage], [session.id, ownerId, 'hi-IN']);
  const after = await state(session);
  assert.equal(after.session.preferredLanguage, 'hi-IN');
  assert.deepEqual(after.goals.map(({ id, title, proofRule }) => ({ id, title, proofRule })),
    before.goals.map(({ id, title, proofRule }) => ({ id, title, proofRule })));
  assert.deepEqual(await assertChecklist(session, 'pending'), beforeChecklist);
  assert.equal((await workspaces(ownerId)).workspaces[0].preferredLanguage, 'hi-IN');
});

add('G11', 'P0', 'Downscale decline, acceptance replay and later offer preserve terms', async () => {
  const { session, envelope } = await fixture();
  card((await chat(session, exam)).replies, 'downscale');
  await decide(session, envelope.id, false);
  let current = (await vault(session, locked, ['deposit'])).envelopes.find(({ id }) => id === envelope.id);
  assert.deepEqual([current.miniGoal, current.downscaleAccepted], [null, false]);
  const offered = card((await chat(session, exam)).replies, 'downscale');
  await decide(session, envelope.id, true);
  const repeated = await decide(session, envelope.id, true, { status: [200, 201, 409] });
  if (repeated.status === false) assert.equal(repeated.error.code, conflict.code);
  const later = await chat(session, 'I have a fever and need to rest.');
  assert.ok(later.replies.every(({ cardType }) => cardType !== 'downscale'));
  current = (await vault(session, locked, ['deposit'])).envelopes.find(({ id }) => id === envelope.id);
  assert.deepEqual([current.miniGoal, current.downscaleAccepted], [offered.miniGoal, true]);
});

add('P16', 'P0', 'Inert markup round-trips through goal, chat and proof input', async () => {
  const session = await create();
  const marker = '<em>Edge marker</em>';
  const { goal: saved, envelope } = await goal(session, `Study notes ${marker}`);
  const sent = await chat(session, `My notes include ${marker}.`);
  const persisted = await state(session);
  assert.ok(saved.title.endsWith(marker) && persisted.goals.some(({ title }) => title === saved.title));
  assert.ok(persisted.messages.some(({ id, text }) => id === sent.userMessage.id && text.endsWith(`${marker}.`)));
  const proofId = await pending(saved.id, await proofImage(16));
  verdict(await answer(proofId, `${marker} ${goodAnswer}`), 'verified', 20);
  envelopeStatus(await vault(session, [180, 20, 0], ['deposit', 'unlock']), envelope.id, 'unlocked');
  evidence.notes.push('API JSON/behavior only. Browser rendering and persisted answer storage are outside public API visibility.');
});

add('G01', 'P0', 'Funded shares split in goal order without zero-rupee rows', async () => {
  const session = await create();
  const ids = [];
  for (let count = 1; count <= 21; count++) {
    const created = await goal(session, `Study section ${count}`);
    ids.push(created.goal.id);
    if ([1, 2, 3, 21].includes(count)) {
      const snapshot = await vault(session, locked, ['deposit']);
      const shares = ids.map((id) => snapshot.envelopes.find(({ goalId }) => goalId === id)?.amountInr ?? 0);
      const expected = { 1: [20], 2: [10, 10], 3: [7, 7, 6], 21: [...Array(20).fill(1), 0] };
      assert.deepEqual(shares, expected[count]);
      if (count === 21) assert.equal(created.envelope, null);
    }
  }
});

add('G02', 'P0', 'New goal after full settlement is unfunded and proof returns 409', async () => {
  const { session, goal: activeGoal } = await fixture();
  const image = await proofImage(21);
  verdict(await answer(await pending(activeGoal.id, image), goodAnswer), 'verified', 20);
  const next = await goal(session, 'Summarize the next section');
  assert.equal(next.envelope, null);
  await submit(next.goal.id, image, conflict);
  const snapshot = await vault(session, [180, 20, 0], ['deposit', 'unlock']);
  assert.ok(snapshot.envelopes.every(({ goalId }) => goalId !== next.goal.id));
});

add('G12', 'P0', 'Downscale unlocks min(10, share) and records only positive rollover', async () => {
  for (const [count, share] of [[1, 20], [2, 10], [3, 7]]) {
    const { session, goal: activeGoal, envelope } = await fixture(count);
    const offer = card((await chat(session, exam)).replies, 'downscale');
    const amount = Math.min(10, share);
    const remainder = share - amount;
    assert.deepEqual([offer.envelopeId, offer.unlockInr, offer.rolloverInr], [envelope.id, amount, remainder]);
    await decide(session, envelope.id, true);
    await vault(session, locked, ['deposit']);
    const proofId = await pending(activeGoal.id, await proofImage(23));
    verdict(await answer(proofId, goodAnswer), 'verified', amount, remainder);
    const types = remainder ? ['deposit', 'downscale_unlock', 'rollover'] : ['deposit', 'downscale_unlock'];
    const snapshot = await vault(session, [200 - amount, amount, 0], types);
    envelopeStatus(snapshot, envelope.id, 'partial_downscale');
    const buffers = snapshot.envelopes.filter(({ kind }) => kind === 'buffer');
    assert.deepEqual(buffers.map(({ amountInr, status }) => [amountInr, status]), remainder ? [[remainder, 'locked']] : []);
    if (remainder) assert.equal(snapshot.ledger.at(-1).envelopeId, buffers[0].id);
  }
});

add('P01', 'P0', 'Grounded proof pays the exact share and produces one receipt and one progress note', async () => {
  const { session, goals } = await fixture(2);
  const { goal: activeGoal, envelope } = goals[0];
  const proofId = await pending(activeGoal.id, await proofImage(24));
  await vault(session, locked, ['deposit']);
  const result = verdict(await answer(proofId, goodAnswer), 'verified', 10);
  assert.ok(result.confidence >= proofThreshold);
  assert.deepEqual([result.submissionId, result.envelopeId], [proofId, envelope.id]);
  const snapshot = await vault(session, [190, 10, 0], ['deposit', 'unlock']);
  envelopeStatus(snapshot, envelope.id, 'unlocked');
  envelopeStatus(snapshot, goals[1].envelope.id, 'locked');
  assert.equal(snapshot.ledger.at(-1).envelopeId, envelope.id);
  const { cards } = await progress(session);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].goalId, activeGoal.id);
  assert.ok(cards[0].extractedText.trim());
});

add('P04', 'P0', 'Same photo and its JPEG re-encode reject across funded goals', async () => {
  const { session, goals } = await fixture(2);
  const original = await proofImage(22, 'png');
  await pending(goals[0].goal.id, original);
  duplicate(await submit(goals[1].goal.id, original));
  const jpeg = await sharp(Buffer.from(original.imageBase64, 'base64')).jpeg({ quality: 76 }).toBuffer();
  duplicate(await submit(goals[1].goal.id, { imageBase64: jpeg.toString('base64'), mimeType: 'image/jpeg' }));
  const snapshot = await vault(session, locked, ['deposit']);
  for (const { envelope } of goals) envelopeStatus(snapshot, envelope.id, 'locked');
});

add('P05', 'P0', 'Mock proof answers hold below 80 and unlock on a grounded answer', async () => {
  const samples = [['idk', 'held', 75, 0], ['My favorite pizza topping is pineapple.', 'held', 45, 0], [goodAnswer, 'verified', 100, 20]];
  for (const [text, label, score, amount] of samples) {
    const { session, goal: activeGoal } = await fixture();
    const proofId = await pending(activeGoal.id, await proofImage(25));
    const response = await answer(proofId, text);
    assert.equal(verdict(response, label, amount).confidence, score);
    assertProofRetry(response.messages, proofId, label === 'held');
    await vault(session, [200 - amount, amount, 0], amount ? ['deposit', 'unlock'] : ['deposit']);
    if (score === 45) {
      const fresh = await retake(proofId, await proofImage(26));
      assert.equal(verdict(fresh, 'rejected').confidence, score);
      assertProofRetry(fresh.messages, proofId, false);
      await vault(session, locked, ['deposit']);
    }
  }
  evidence.notes.push('The mock heuristic exposes representative scores of 45, 75 and 100. Exact 79 and 80 are unavailable through mock HTTP.');
});

add('P07', 'P0', 'Resubmitting original proof during retake rejects and pays nothing', async () => {
  const { session, goal: activeGoal, envelope } = await fixture();
  const image = await proofImage(31);
  const proofId = await pending(activeGoal.id, image);
  verdict(await answer(proofId, 'idk'), 'held');
  duplicate(await retake(proofId, image));
  envelopeStatus(await vault(session, locked, ['deposit']), envelope.id, 'locked');
});

add('P08', 'P0', 'One retake slot per envelope before reservation is consumed and afterward', async () => {
  const { session, goal: activeGoal, envelope } = await fixture();
  const image = await proofImage(41);
  const proofId = await pending(activeGoal.id, image);
  card((await answer(proofId, 'idk')).messages, 'proof_request', 'retake');
  const assertNoSecondRetake = async (seed) => {
    const other = await pending(activeGoal.id, await proofImage(seed));
    const response = await answer(other, 'idk');
    verdict(response, 'held');
    assertProofRetry(response.messages, other, false);
    await retake(other, await proofImage(44), conflict);
  };
  await assertNoSecondRetake(42);
  duplicate(await retake(proofId, image));
  await assertNoSecondRetake(43);
  envelopeStatus(await vault(session, locked, ['deposit']), envelope.id, 'locked');
});

add('P09', 'P0', 'Invalid evidence bytes, file size and mismatched MIME are rejected without settlement', async () => {
  const { session, goal: activeGoal, envelope } = await fixture();
  const before = await state(session);
  const rejected = [
    { imageBase64: '@!?' , mimeType: 'image/jpeg' },
    { imageBase64: Buffer.from('plain-text fixture').toString('base64'), mimeType: 'image/png' },
    { imageBase64: Buffer.alloc(8 * 1024 * 1024 + 1).toString('base64'), mimeType: 'image/jpeg' },
  ];
  evidence.notes.push('Oversize image is an all-zero buffer of 8 MiB + 1 byte. Public routes expose messages and balances, but no direct proof-row listing.');
  for (const image of rejected) await submit(activeGoal.id, image, invalid);
  assert.deepEqual((await state(session)).messages, before.messages);
  const mismatch = { ...await proofImage(61, 'png'), mimeType: 'application/pdf' };
  await submit(activeGoal.id, mismatch, invalid);
  assert.deepEqual((await state(session)).messages, before.messages);
  envelopeStatus(await vault(session, locked, ['deposit']), envelope.id, 'locked');
});

add('P10', 'P0', 'Empty and oversized follow-ups are refused while the exact limit is processed', async () => {
  const { session, goal: activeGoal, envelope } = await fixture();
  const proofId = await pending(activeGoal.id, await proofImage(27));
  const exact = `${goodAnswer} `.repeat(30).slice(0, 999) + '.';
  assert.equal(exact.length, 1000);
  for (const text of ['', '   ', `${exact}a`]) await answer(proofId, text, invalid);
  envelopeStatus(await vault(session, locked, ['deposit']), envelope.id, 'locked');
  verdict(await answer(proofId, exact), 'verified', 20);
  await vault(session, [180, 20, 0], ['deposit', 'unlock']);
});

add('P11', 'P0', 'Illegal follow-up and retake transitions return 409', async () => {
  const { session, goals } = await fixture(2);
  const first = await pending(goals[0].goal.id, await proofImage(31));
  const second = await pending(goals[1].goal.id, await proofImage(32));
  await retake(first, await proofImage(33), conflict);
  verdict(await answer(first, goodAnswer), 'verified', 10);
  await answer(first, goodAnswer, conflict);
  await retake(first, await proofImage(33), conflict);
  const held = await answer(second, 'My favorite pizza topping is pineapple.');
  verdict(held, 'held');
  assertProofRetry(held.messages, second, true);
  await answer(second, goodAnswer, conflict);
  await vault(session, [190, 10, 0], ['deposit', 'unlock']);
});

add('P12', 'P0', 'Concurrent grounded answers produce exactly one settlement', async () => {
  const { session, goal: activeGoal, envelope } = await fixture();
  const proofId = await pending(activeGoal.id, await proofImage(34));
  const results = await Promise.allSettled([goodAnswer, `Yes. ${goodAnswer}`].map((text) => answer(proofId, text, { status: [200, 201, 409] })));
  const snapshot = await vault(session, [180, 20, 0], ['deposit', 'unlock']);
  envelopeStatus(snapshot, envelope.id, 'unlocked');
  assert.equal((await progress(session)).cards.length, 1);
  const responses = results.map((item) => {
    if (item.status === 'rejected') throw item.reason;
    return item.value;
  });
  assert.equal(responses.filter(({ status }) => status === false).length, 1);
  assert.equal(responses.find(({ status }) => status === false).error.code, conflict.code);
  verdict(responses.find(({ status }) => status !== false), 'verified', 20);
});

add('P13', 'P0', 'Fresh images for settled and unfunded targets both conflict', async () => {
  const { session, goal: activeGoal } = await fixture();
  verdict(await answer(await pending(activeGoal.id, await proofImage(35)), goodAnswer), 'verified', 20);
  const before = await vault(session, [180, 20, 0], ['deposit', 'unlock']);
  const unfunded = await goal(session, 'New section');
  assert.equal(unfunded.envelope, null);
  await submit(activeGoal.id, await proofImage(36), conflict);
  await submit(unfunded.goal.id, await proofImage(37), conflict);
  unchanged(before, await vault(session, [180, 20, 0], ['deposit', 'unlock']));
});

add('P15', 'P1', 'Progress search distinguishes empty, unmatched and Unicode queries', async () => {
  const session = await create({ preferredLanguage: 'pa-IN' });
  assert.deepEqual((await progress(session)).cards, []);
  const { goal: activeGoal } = await goal(session, 'ਪਹਿਲਾ ਪੰਨਾ #1');
  verdict(await answer(await pending(activeGoal.id, await proofImage(38)), goodAnswer), 'verified', 20);
  const { cards } = await progress(session);
  assert.equal(cards.length, 1);
  for (const term of ['ਪਹਿਲਾ ਪੰਨਾ', '#1']) {
    assert.deepEqual((await progress(session, term)).cards.map(({ id }) => id), [cards[0].id]);
  }
  assert.deepEqual((await progress(session, 'unmatched-edge-needle')).cards, []);
  await vault(session, [180, 20, 0], ['deposit', 'unlock']);
});

add('V02', 'P1', 'First-step rejects missing input, oversized files and corrupt documents', async () => {
  const session = await create();
  const path = `${sessionPath(session)}/first-step`;
  await request(path, {}, invalid);
  await request(path, { text: '   ' }, invalid);
  await request(path, { pdfBase64: Buffer.alloc(15 * 1024 * 1024 + 1).toString('base64'), mimeType: 'application/pdf' }, invalid);
  await request(path, { pdfBase64: Buffer.from('not an image').toString('base64'), mimeType: 'image/png' }, invalid);
  assert.deepEqual((await state(session)).messages, []);
  evidence.notes.push('Oversize payload is an all-zero buffer of 15 MiB + 1 byte. The corrupt PDF fixture is the ASCII text not a PDF.');
  await request(path, { pdfBase64: Buffer.from('not a PDF').toString('base64'), mimeType: 'application/pdf' }, invalid);
  assert.deepEqual((await state(session)).messages, []);
});

add('V05', 'P0', 'Missing or malformed media keys and a parent-segment key fail safely', async () => {
  const missing = { status: 404, code: 'NOT_FOUND' };
  await request(`/media/audio/${'f'.repeat(40)}.wav`, undefined, missing);
  await request(`/media/audio/${encodeURIComponent('edge bad key!')}`, undefined, missing);
  await request(`/media/audio/${encodeURIComponent('../nonexistent-edge.wav')}`, undefined, missing);
});

add('V10', 'P1', 'Translation enforces array and character limits', async () => {
  const translate = (texts, options) => request('/translate', { texts, sourceLanguage: 'en-IN', targetLanguage: 'hi-IN' }, options);
  assert.deepEqual(await translate([]), { translations: [] });
  const labels = Array.from({ length: 50 }, (_, index) => `Edge label ${index}`);
  assert.deepEqual((await translate(labels)).translations, labels);
  await translate([...labels, 'One more'], invalid);
  const text = 'a'.repeat(1000);
  assert.deepEqual((await translate([text])).translations, [text]);
  await translate([`${text}a`], invalid);
});

add('V12', 'P0', 'Unsupported translation languages return 400 and Odia works in the API contract', async () => {
  const session = await create({ preferredLanguage: 'od-IN' });
  assert.equal(session.preferredLanguage, 'od-IN');
  for (const route of ['/translate', '/translate/ui']) {
    const texts = ['Open the first page.'];
    await request(route, { texts, targetLanguage: 'zz-IN' }, invalid);
    assert.deepEqual((await request(route, { texts, targetLanguage: 'od-IN' })).translations, texts);
  }
  await request('/translate', { texts: ['Open the first page.'], sourceLanguage: 'zz-IN', targetLanguage: 'od-IN' }, invalid);
  evidence.notes.push('Mock translation is passthrough. This case tests provider-independent Odia code acceptance.');
});

add('H06', 'P0', 'Replay after an ambiguous client response cannot append another payout', async () => {
  const { session, goal: activeGoal } = await fixture();
  const image = await proofImage(39);
  const proofId = await pending(activeGoal.id, image);
  const committed = await answer(proofId, goodAnswer);
  verdict(committed, 'verified', 20);
  const before = await vault(session, [180, 20, 0], ['deposit', 'unlock']);
  await answer(proofId, goodAnswer, conflict);
  await submit(activeGoal.id, image, conflict);
  assert.equal((await progress(session)).cards.length, 1);
  unchanged(before, await vault(session, [180, 20, 0], ['deposit', 'unlock']));
});

const notCovered = [
  { ids: ['G04', 'G05', 'G06', 'G07', 'G08', 'G09'], reason: 'Requires an injected backend clock and disposable DB fixtures.' },
  { ids: ['P05', 'P08'], reason: 'Mock HTTP cannot force scores of 79 or 80, Clef relevance/authenticity below 0.45, or upstream failure to exercise retake-slot release.' },
  { ids: ['P09', 'P16'], reason: 'Direct proof-row inspection and browser rendering checks use other test layers.' },
  { ids: ['C01', 'C02', 'C03', 'P02', 'P03', 'P14', 'V06', 'V07', 'V09', 'V11', 'L01'], reason: 'Targeted live-provider coverage is excluded.' },
];

async function main() {
  const health = await request('/health');
  assert.equal(health.status, 'ok');
  assert.equal(health.sarvamProvider, 'mock', 'Refusing to run. Port 4010 must report sarvamProvider=mock.');
  const timestamp = new Date().toISOString();
  const runId = `${timestamp.slice(0, 10).replaceAll('-', '')}-${timestamp.slice(11, 19).replaceAll(':', '')}`;
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', cwd: new URL('../', import.meta.url) }).trim();
  const results = [];

  for (const { id, priority, name, run } of cases) {
    evidence = { requests: [], vaults: [], notes: [] };
    sessions = new Set();
    const failures = [];
    try { await run(); } catch (error) { failures.push(error.message); }
    for (const sessionId of sessions) {
      try {
        const view = await vault({ id: sessionId });
        evidence.vaults.push({ sessionId, depositInr: view.session.depositInr, balances: balances(view.session),
          envelopes: view.envelopes.map(({ id, amountInr, status, kind }) => ({ id, amountInr, status, kind })),
          ledger: view.ledger.map(({ type, amountInr, envelopeId }) => ({ type, amountInr, envelopeId })), invariant: 'pass' });
      } catch (error) {
        evidence.vaults.push({ sessionId, invariant: 'fail', message: error.message });
        failures.push(`Vault ${sessionId}: ${error.message}`);
      }
    }

    const status = failures.length ? 'fail' : 'pass';
    if (failures.length) evidence.failures = failures;
    results.push({ id, priority, name, status, evidence });
    console.log(`${status.toUpperCase()} ${id} ${name}${failures.length ? `: ${failures.join(' | ')}` : ''}`);
  }

  const failed = results.filter(({ status }) => status === 'fail');
  const totals = { cases: results.length, passed: results.length - failed.length, failed: failed.length,
    p0Failed: failed.filter(({ priority }) => priority === 'P0').length };
  const directory = new URL('./reports/', import.meta.url);
  const filename = `e2e-edge-${runId}.json`;
  await mkdir(directory, { recursive: true });
  await writeFile(new URL(filename, directory), `${JSON.stringify({ runId, commit, provider: health.sarvamProvider, baseUrl: base,
    totals, cases: results, notCovered }, null, 2)}\n`, { flag: 'wx' });
  console.log(`Edge E2E: ${totals.passed}/${totals.cases} passed, ${totals.failed} failed, ${totals.p0Failed} P0 failures. Report: evals/reports/${filename}`);
  if (totals.failed) process.exitCode = 1;
}

try { await main(); } catch (error) {
  console.error(`Edge E2E stopped: ${error.message}`);
  process.exitCode = 1;
}
