import assert from 'node:assert/strict';

const baseUrl = new URL(process.env.BASE_URL || 'http://localhost:4010');
const prefix = '/api/v1';
const zeroHash = '0'.repeat(64);
export const goodAnswer = 'The second point says to explain the main idea with one example.';
export const proofThreshold = 80;
export const absentId = '00000000-0000-4000-8000-000000000000';

export class FatalSarvamError extends Error {}

export async function api(path, body, expected) {
  const url = path === '/health' ? path : `${prefix}${path}`;
  const method = body === undefined ? 'GET' : 'POST';
  const response = await fetch(new URL(url, baseUrl), {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    // Permit the API's bounded OCR polling and provider retries to finish before moving on.
    signal: AbortSignal.timeout(420_000),
  });
  const raw = await response.text();
  const context = `${method} ${url} → HTTP ${response.status}: ${raw.slice(0, 1800)}`;
  assert.match(response.headers.get('content-type') ?? '', /application\/json/i, context);
  const envelope = JSON.parse(raw);
  assert.equal(envelope.statusCode, response.status, context);
  if (envelope.status === false && envelope.error?.code === 'SARVAM_UNAVAILABLE') {
    const upstreamStatus = envelope.error.details?.status;
    const diagnostic = `${method} ${url} → HTTP ${response.status} SARVAM_UNAVAILABLE${
      upstreamStatus ? ` (Sarvam HTTP ${upstreamStatus})` : ''}: ${envelope.message}`;
    const missingKey = /sarvam api key is not configured/i.test(envelope.message);
    if ([401, 402, 403].includes(upstreamStatus) || missingKey) throw new FatalSarvamError(diagnostic);
    throw new Error(diagnostic);
  }
  if (expected) assert.equal(response.status, expected.status, context);
  if (expected?.status >= 400) {
    assert.equal(envelope.status, false, context);
    assert.ok(!Object.hasOwn(envelope, 'data'), context);
    assert.ok(typeof envelope.message === 'string' && envelope.message.trim(), context);
    assert.match(envelope.error?.code ?? '', /^[A-Z][A-Z0-9_]*$/, context);
    if (expected.code) assert.equal(envelope.error.code, expected.code, context);
    return { httpStatus: response.status, ...envelope };
  }
  assert.ok((method === 'POST' ? [200, 201] : [200]).includes(response.status), context);
  assert.equal(envelope.status, true, context);
  assert.ok(Object.hasOwn(envelope, 'data') && !Object.hasOwn(envelope, 'error'), context);
  return envelope.data;
}

export async function providerLabel() {
  const health = await api('/health');
  assert.equal(health.status, 'ok');
  assert.ok(['mock', 'live'].includes(health.sarvamProvider));
  return health.sarvamProvider;
}

export const sessionPath = (sessionId) => `/sessions/${sessionId}`;
export const createSession = (name, preferredLanguage = 'en-IN') => api('/sessions', { name, preferredLanguage });
export const createGoal = (sessionId, title = 'Summarize 10 study pages', proofRule = 'Show handwritten notes and explain your second point.') =>
  api(`${sessionPath(sessionId)}/goals`, { title, category: 'study', proofRule });
export const chat = (sessionId, text) => api(`${sessionPath(sessionId)}/chat`, { text }, { status: 201 });
export const submit = (goalId, image) => api(`/goals/${goalId}/proofs`, image);
export const followup = (id, answerText, error) => api(`/proofs/${id}/followup`, { answerText }, error);
export const retake = (id, image, error) => api(`/proofs/${id}/retake`, image, error);
export const progress = (sessionId, query = '') => api(`${sessionPath(sessionId)}/progress?q=${encodeURIComponent(query)}`);

export function card(messages, type, mode) {
  const message = messages.find(({ cardType, cardPayload }) => cardType === type && (!mode || cardPayload?.mode === mode));
  assert.ok(message?.cardPayload, `Missing ${type}${mode ? ` (${mode})` : ''}: ${JSON.stringify(messages).slice(0, 1500)}`);
  return message.cardPayload;
}

export function acceptedPracticality(replies) {
  const plan = card(replies, 'practicality');
  assert.equal(plan.verdict, 'accepted');
  assert.ok(Number.isInteger(plan.score) && plan.score >= 50 && plan.score <= 100);
  for (const text of [plan.title, plan.reason, plan.summary]) assert.ok(text?.trim());
  for (const value of [plan.timeframeDays, plan.dailyMinutes, plan.allocatedInr, plan.totalDays]) {
    assert.ok(Number.isInteger(value) && value > 0);
  }
  assert.ok(plan.todayItems.length > 0);
  for (const item of plan.todayItems) assert.ok(item.title?.trim() && item.proofRequirement?.trim());
  assert.equal(plan.counterProposal, null);
  return plan;
}

export function assertProofRetry(messages, submissionId, available) {
  assert.equal(card(messages, 'verification_result').retryAvailable, available);
  if (available) assert.equal(card(messages, 'proof_request', 'retake').submissionId, submissionId);
  else assert.ok(messages.every(({ cardType }) => cardType !== 'proof_request'));
}

export async function wav(audioUrl) {
  assert.ok(typeof audioUrl === 'string' && audioUrl.length > 0, 'Missing audio URL');
  const url = new URL(audioUrl, baseUrl);
  assert.equal(url.origin, baseUrl.origin, 'WAV must come from the tested API');
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200, `GET ${url.pathname}`);
  assert.match(response.headers.get('content-type') ?? '', /^audio\/wav(?:;|$)/i);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
  assert.ok(bytes.length > 44, 'WAV contains no audio data');
  return bytes;
}

export function wavDurationSeconds(bytes) {
  let byteRate = 0;
  let audioBytes = 0;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const type = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    assert.ok(start + size <= bytes.length, `Truncated WAV ${type} chunk`);
    if (type === 'fmt ' && size >= 16) byteRate = bytes.readUInt32LE(start + 8);
    if (type === 'data') audioBytes += size;
    offset = start + size + (size % 2);
  }
  assert.ok(byteRate > 0 && audioBytes > 0, 'WAV is missing format or audio data');
  return audioBytes / byteRate;
}

export async function studyNoteImage() {
  const { default: sharp } = await import('sharp');
  const note = Buffer.from(`<svg width="1120" height="760" xmlns="http://www.w3.org/2000/svg">
    <rect width="1120" height="760" fill="#ded7cb"/>
    <rect x="48" y="42" width="1024" height="676" fill="#fffdf6"/>
    <path d="M 96,248 H 1018 M 96,418 H 1018 M 96,588 H 1018" stroke="#c0cde0" stroke-width="3"/>
    <g font-family="Arial, sans-serif" font-size="42" fill="#1b263b">
      <text x="100" y="140" font-size="64" font-weight="bold">Photosynthesis notes</text>
      <text x="100" y="226">1. Chlorophyll in leaves absorbs sunlight.</text>
      <text x="100" y="344">2. Plants use water and carbon dioxide</text>
      <text x="150" y="398">to make glucose using light energy.</text>
      <text x="100" y="565">3. Oxygen is released as a by-product.</text>
    </g>
  </svg>`);
  const bytes = await sharp(note).png().toBuffer();
  return { imageBase64: bytes.toString('base64'), mimeType: 'image/png' };
}

export async function proofImage(seed, format = 'jpeg') {
  const { default: sharp } = await import('sharp');
  // A seeded grid of gray tiles gives visibly different images and distinct perceptual hashes.
  const width = 180;
  const height = 160;
  const tiles = Array.from({ length: 72 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return 24 + (seed >>> 24) % 208;
  });
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 3;
      pixels.fill(tiles[Math.floor(y / 20) * 9 + Math.floor(x / 20)], offset, offset + 3);
    }
  }
  const bytes = await sharp(pixels, { raw: { width, height, channels: 3 } }).toFormat(format).toBuffer();
  return { imageBase64: bytes.toString('base64'), mimeType: `image/${format}` };
}

export const balances = (session) => [session.vaultLockedInr, session.vaultUnlockedInr, session.vaultForfeitedInr];

export function assertVault(vault, expectedBalances, expectedTypes) {
  const { session, ledger } = vault;
  assert.equal(session.depositInr, 200);
  const current = balances(session);
  assert.ok(current.every((value) => Number.isInteger(value) && value >= 0));
  assert.equal(current.reduce((sum, value) => sum + value), session.depositInr);
  if (expectedBalances) assert.deepEqual(current, expectedBalances);
  assert.equal(ledger[0]?.type, 'deposit');
  assert.equal(ledger[0].amountInr, session.depositInr);
  if (expectedTypes) assert.deepEqual(ledger.map(({ type }) => type), expectedTypes);

  const settled = new Set();
  let previousHash = zeroHash;
  let entryBalances;
  for (const entry of ledger) {
    assert.equal(entry.prevHash, previousHash, `Broken ledger chain at ${entry.id}`);
    assert.match(entry.entryHash, /^[a-f0-9]{64}$/);
    assert.notEqual(entry.entryHash, zeroHash);
    previousHash = entry.entryHash;
    entryBalances = [entry.lockedAfterInr, entry.unlockedAfterInr, entry.forfeitedAfterInr];
    assert.ok(entryBalances.every((value) => Number.isInteger(value) && value >= 0));
    assert.equal(entryBalances.reduce((sum, value) => sum + value), session.depositInr);
    if (entry.type === 'unlock' || entry.type === 'downscale_unlock') {
      assert.ok(entry.envelopeId, `Missing envelope for unlock ${entry.id}`);
      assert.ok(!settled.has(entry.envelopeId), `Envelope ${entry.envelopeId} unlocked twice`);
      settled.add(entry.envelopeId);
    }
  }
  assert.deepEqual(entryBalances, current);
  return vault;
}

export async function vault(sessionId, expectedBalances, expectedTypes) {
  const value = await api(`${sessionPath(sessionId)}/vault`);
  assert.equal(value.session.id, sessionId);
  return assertVault(value, expectedBalances, expectedTypes);
}

export function envelopeStatus(value, envelopeId, status) {
  assert.equal(value.envelopes.find(({ id }) => id === envelopeId)?.status, status, `Envelope ${envelopeId}`);
}
