import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { assertVault, balances } from './harness.mjs';
import { scenarios } from './persona-scenarios.mjs';

const json = 'application/json';
const binaryField = /base64|^dataUri$/i;

function compact(value, key = '') {
  if (typeof value === 'string') {
    if (binaryField.test(key) || value.startsWith('data:') || /^[A-Za-z0-9+/=]{256,}$/.test(value)) {
      return { redactedCharacters: value.length };
    }
    return value.length > 600 ? value.slice(0, 600) + `… (${value.length} characters)` : value;
  }
  if (Array.isArray(value)) return value.map((item) => compact(item, key));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([field, item]) => [field, compact(item, field)]));
}

function responseEvidence(data) {
  if (Array.isArray(data?.ledger)) {
    const { ledger, ...snapshot } = data;
    return compact({
      ...snapshot,
      ledger: ledger.map(({ id, type, amountInr, envelopeId, lockedAfterInr, unlockedAfterInr, forfeitedAfterInr }) => ({
        id, type, amountInr, envelopeId, lockedAfterInr, unlockedAfterInr, forfeitedAfterInr,
      })),
    });
  }
  if (!Array.isArray(data?.messages) || !Array.isArray(data.goals)) return compact(data);
  const { messages, ...state } = data;
  return compact({ ...state, messageCount: messages.length });
}

function context(base, result, strictScript = false) {
  const sessions = new Set();

  async function request(path, body, { status, code, raw } = {}) {
    const method = body === undefined && raw === undefined ? 'GET' : 'POST';
    const entry = { method, path, ...(raw === undefined ? { body: compact(body) } : { raw: compact(raw) }) };
    result.requests.push(entry);
    const url = new URL(path === '/health' ? path : `/api/v1${path}`, base);
    const response = await fetch(url, {
      method, headers: method === 'POST' ? { 'Content-Type': json } : undefined,
      body: raw ?? JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(30_000),
    });
    entry.httpStatus = response.status;
    const text = await response.text();
    let envelope;
    try { envelope = JSON.parse(text); } catch {
      entry.error = compact(text);
      assert.fail(`${method} ${path}: HTTP ${response.status} did not return JSON`);
    }
    entry.response = envelope.status === true
      ? { status: true, statusCode: envelope.statusCode, data: responseEvidence(envelope.data) }
      : compact(envelope);
    if (path.endsWith('/chat') && envelope.data?.replies) {
      const { userMessage, replies } = envelope.data;
      result.transcript.push(compact({
        sessionId: userMessage.sessionId, user: userMessage.text, language: userMessage.language,
        replies: replies.map(({ text, language, cardType, suggestions }) => ({ text, language, cardType, suggestions })),
      }));
    }
    const label = `${method} ${path}`;
    assert.match(response.headers.get('content-type') ?? '', /application\/json/i, label);
    const expected = [status ?? (method === 'GET' ? 200 : [200, 201])].flat();
    assert.ok(expected.includes(response.status), `${label}: expected HTTP ${expected.join('/')}, received ${response.status}`);
    assert.equal(envelope.statusCode, response.status, label);
    assert.equal(envelope.status, response.ok, label);
    const forbiddenField = response.ok ? 'error' : 'data';
    assert.ok(!Object.hasOwn(envelope, forbiddenField), label);
    if (response.ok) {
      assert.ok(Object.hasOwn(envelope, 'data'), label);
      return envelope.data;
    }
    assert.ok(envelope.message?.trim(), label);
    assert.match(envelope.error?.code ?? '', /^[A-Z][A-Z0-9_]+$/, label);
    if (code) assert.equal(envelope.error.code, code, label);
    return envelope;
  }

  const pathFor = (session) => `/sessions/${session.id}`;
  const state = (session) => request(`${pathFor(session)}/state`);
  const vault = async (session, expected, types) =>
    assertVault(await request(`${pathFor(session)}/vault`), expected, types);

  return {
    request, pathFor, state, vault, strictScript,
    async create(preferredLanguage = 'en-IN', ownerId) {
      const session = await request('/sessions', { name: `Persona ${result.id}`, preferredLanguage, ownerId }, { status: 201 });
      sessions.add(session);
      assert.equal(session.preferredLanguage, preferredLanguage);
      return session;
    },
    chat: (session, text, options) => request(`${pathFor(session)}/chat`, { text }, options),
    checklist: (session) => request(`${pathFor(session)}/checklist`),
    workspaces: (ownerId) => request(`/workspaces?ownerId=${encodeURIComponent(ownerId)}`),
    async check(name, run) {
      const check = { name, pass: false };
      result.checks.push(check);
      const value = await run();
      check.pass = true;
      return value;
    },
    async summarize() {
      for (const session of sessions) {
        try {
          const [snapshot, ledger] = await Promise.all([state(session), vault(session)]);
          result.state.push(compact({
            sessionId: session.id, language: snapshot.session.preferredLanguage, turns: snapshot.session.onboardingTurns,
            onboardingComplete: snapshot.session.onboardingComplete, balances: balances(ledger.session),
            ledger: ledger.ledger.map(({ type, amountInr }) => ({ type, amountInr })),
            goals: snapshot.goals.map(({ id, title }) => ({ id, title })),
            envelopes: ledger.envelopes.map(({ status, amountInr }) => ({ status, amountInr })),
            checklist: snapshot.checklist.map(({ title, status }) => ({ title, status })),
          }));
        } catch (error) {
          result.state.push({ sessionId: session.id, error: error.message });
          result.summaryError ??= error.message;
        }
      }
    },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const only = args.find((arg) => arg.startsWith('--only='));
  const strictScript = args.includes('--strict-script');
  assert.equal(args.length, Number(Boolean(only)) + Number(strictScript),
    'Usage: node evals/persona-loop.mjs [--only=<id>] [--strict-script]');
  const selected = only ? scenarios.filter(({ id }) => id === only.slice(7)) : scenarios;
  assert.ok(selected.length, `Unknown scenario: ${only?.slice(7)}`);
  const base = new URL(process.env.BASE_URL || 'http://localhost:4010');
  if (strictScript) assert.ok(process.env.BASE_URL && only, '--strict-script requires an explicit BASE_URL and --only=<id>');
  else assert.match(base.href, /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):4010\/$/,
    'BASE_URL must point to the local mock API on port 4010');
  const health = await context(base, { requests: [] }).request('/health');
  assert.equal(health.status, 'ok');
  assert.equal(health.sarvamProvider, strictScript ? 'live' : 'mock', 'Health provider disagrees with requested mode');
  const generatedAt = new Date().toISOString();
  const results = [];
  for (const { id, run } of selected) {
    const result = { id, pass: false, checks: [], transcript: [], requests: [], state: [] };
    results.push(result);
    const current = context(base, result, strictScript);
    try {
      await run(current);
      result.pass = true;
    } catch (error) {
      result.error = error.message;
      const check = result.checks.at(-1);
      if (check && !check.pass) check.error = error.message;
    }
    await current.summarize();
    if (result.summaryError) {
      result.pass = false;
      result.error ??= result.summaryError;
    }
    console.log(result.pass ? `PASS ${id}` : `FAIL ${id}: ${result.error.split('\n')[0]}`);
  }
  const passed = results.filter(({ pass }) => pass).length;
  const totals = { cases: results.length, passed, failed: results.length - passed };
  const filename = `persona-loop-${health.sarvamProvider}-${generatedAt.replace(/[:.]/g, '-')}.json`;
  const directory = new URL('./reports/', import.meta.url);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL(filename, directory), JSON.stringify({ generatedAt, provider: health.sarvamProvider, totals, scenarios: results }, null, 2) + '\n', { flag: 'wx' });
  console.log(`Persona loop (${health.sarvamProvider}): ${passed}/${totals.cases} passed. Report: evals/reports/${filename}`);
  if (totals.failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Persona loop aborted: ${error.message}`);
  process.exitCode = 1;
});
