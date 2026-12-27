/**
 * Lead E2E check: business-date boundaries, plan window, settlement, forfeits, races,
 * recalibration, downscale/buffer and ledger hash-chain invariants (plan rows G01-G15).
 *
 * Runs against an ISOLATED disposable Postgres database (never the dev DB), because
 * settlement sweeps every session and the business-date tests travel into the future.
 *
 * Usage:
 *   DATABASE_URL="postgresql://pakkakar:pakkakar@127.0.0.1:5435/pakkakar_e2e_dbclock?schema=public" \
 *     node tools/e2e-db-clock.cjs [--report evals/reports/e2e-db-clock.json]
 */
const { mkdirSync, writeFileSync } = require('node:fs');
const { dirname, resolve } = require('node:path');
const { PrismaClient } = require('@prisma/client');
const { VaultService, MIN_DAILY_BUDGET_INR } = require('../apps/api/dist/vault/vault.service.js');
const {
  GENESIS_HASH,
  applyVaultMovement,
  assertVaultInvariant,
  hashLedgerEntry,
  verifyLedgerChain,
} = require('../apps/api/dist/vault/ledger.logic.js');
const { addDaysIst, istDateKey } = require('../apps/api/dist/common/ist.js');

const prisma = new PrismaClient();
const localization = {
  localizeText: async (text) => text,
  localizeContent: async (text, payload) => ({ text, cardPayload: payload ?? null }),
};
const vault = new VaultService(prisma, localization);

const cases = [];
function record(id, name, pass, detail) {
  cases.push({ id, name, pass: Boolean(pass), detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${id}] ${name}${detail ? ` :: ${detail}` : ''}`);
}
function expectErrorCode(fn, code) {
  return fn().then(
    () => ({ ok: false, got: 'no error' }),
    (error) => ({ ok: error && error.code === code, got: error && (error.code || error.message) }),
  );
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newSession(name, goalCount = 1) {
  const session = await vault.createSession({ preferredLanguage: 'en-IN', name });
  const goals = [];
  for (let i = 0; i < goalCount; i += 1) {
    const created = await vault.createGoal(session.id, { title: `${name} goal ${i + 1}`, category: 'study' });
    goals.push(created);
    await sleep(6); // keep createdAt ordering deterministic
  }
  return { sessionId: session.id, goals };
}

async function backdateGoal({ sessionId, goal, envelopeId, dateIst, pastDate }) {
  const at = pastDate ?? new Date(`${dateIst}T06:00:00.000Z`);
  await prisma.dailyEnvelope.update({
    where: { id: envelopeId },
    data: { dateIst, createdAt: at },
  });
  await prisma.goal.update({ where: { id: goal.id }, data: { createdAt: at } });
  await prisma.session.update({ where: { id: sessionId }, data: { createdAt: at } });
}

async function readSessionState(sessionId) {
  const [session, envelopes, ledger, messages, goals] = await Promise.all([
    prisma.session.findUnique({ where: { id: sessionId } }),
    prisma.dailyEnvelope.findMany({ where: { sessionId }, orderBy: [{ dateIst: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] }),
    prisma.vaultLedgerEntry.findMany({ where: { sessionId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }),
    prisma.message.findMany({ where: { sessionId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }),
    prisma.goal.findMany({ where: { sessionId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }),
  ]);
  return { session, envelopes, ledger, messages, goals };
}

function invariantOk(session) {
  try {
    assertVaultInvariant(
      { lockedInr: session.vaultLockedInr, unlockedInr: session.vaultUnlockedInr, forfeitedInr: session.vaultForfeitedInr },
      session.depositInr,
    );
    return true;
  } catch {
    return false;
  }
}

/** Verifies hash links + recomputes every entry hash + replays balances from movements. */
async function auditLedger(sessionId, { tamperCopy = false } = {}) {
  const state = await readSessionState(sessionId);
  const { session, ledger } = state;
  const issues = [];

  // Follow prevHash links from genesis (order-independent of timestamp ties).
  const byPrev = new Map(ledger.map((entry) => [entry.prevHash, entry]));
  const ordered = [];
  let cursor = GENESIS_HASH;
  let guard = 0;
  while (byPrev.has(cursor) && guard <= ledger.length) {
    const next = byPrev.get(cursor);
    ordered.push(next);
    cursor = next.entryHash;
    guard += 1;
  }
  if (ordered.length !== ledger.length) issues.push(`chain reachable ${ordered.length}/${ledger.length}`);
  if (session.ledgerHeadHash !== (ordered[ordered.length - 1]?.entryHash ?? null)) issues.push('ledgerHeadHash mismatch');

  let balances = { lockedInr: 0, unlockedInr: 0, forfeitedInr: 0 };
  for (const entry of ordered) {
    const payload = {
      sessionId: entry.sessionId,
      type: entry.type,
      amountInr: entry.amountInr,
      goalId: entry.goalId,
      envelopeId: entry.envelopeId,
      lockedAfterInr: entry.lockedAfterInr,
      unlockedAfterInr: entry.unlockedAfterInr,
      forfeitedAfterInr: entry.forfeitedAfterInr,
      createdAtIso: entry.createdAt.toISOString(),
    };
    const expectedHash = hashLedgerEntry(entry.prevHash, payload);
    if (expectedHash !== entry.entryHash) issues.push(`hash mismatch for ${entry.id}`);
    try {
      balances = applyVaultMovement(balances, entry.type, entry.amountInr);
    } catch (error) {
      issues.push(`movement error ${entry.type}: ${error.message}`);
    }
    if (
      balances.lockedInr !== entry.lockedAfterInr ||
      balances.unlockedInr !== entry.unlockedAfterInr ||
      balances.forfeitedInr !== entry.forfeitedAfterInr
    ) {
      issues.push(`replay balance mismatch at ${entry.id}`);
    }
  }
  if (
    balances.lockedInr !== session.vaultLockedInr ||
    balances.unlockedInr !== session.vaultUnlockedInr ||
    balances.forfeitedInr !== session.vaultForfeitedInr
  ) {
    issues.push('session balances do not match ledger replay');
  }
  if (!verifyLedgerChain(ordered.map((e) => ({ prevHash: e.prevHash, entryHash: e.entryHash })), GENESIS_HASH)) {
    issues.push('verifyLedgerChain failed');
  }
  if (!invariantOk(session)) issues.push('locked+unlocked+forfeited != deposit');

  if (tamperCopy) {
    const tampered = ordered.map((e) => ({ prevHash: e.prevHash, entryHash: e.entryHash }));
    if (tampered.length) tampered[0].entryHash = 'f'.repeat(64);
    const chainRejects = !verifyLedgerChain(tampered, GENESIS_HASH);
    const fresh = await readSessionState(sessionId);
    const dbUntouched =
      fresh.ledger.length === ledger.length &&
      fresh.ledger.every((entry, index) => entry.entryHash === ledger[index].entryHash);
    if (!chainRejects) issues.push('tampered copy not rejected');
    if (!dbUntouched) issues.push('DB changed after in-memory tamper');
  }
  return { ok: issues.length === 0, issues, state, ordered };
}

async function main() {
  if (!/dbclock|_test|_e2e/i.test(process.env.DATABASE_URL || '')) {
    console.error('Refusing to run: DATABASE_URL must point to an isolated disposable test database (name containing dbclock/_test/_e2e).');
    process.exit(2);
  }
  const health = await prisma.$queryRaw`SELECT 1 AS ok`;
  if (!health) throw new Error('Database unreachable');
  const today = istDateKey();

  // ---------- G01: split across 1/2/3/4/5/21 active goals ----------
  {
    const s1 = await newSession('g01-one', 1);
    const v1 = await vault.getVault(s1.sessionId);
    const own1 = v1.envelopes.filter((e) => e.goalId === s1.goals[0].goal.id);
    record('G01', '1 goal gets full ₹20', own1.length === 1 && own1[0].amountInr === 20, `amounts=${own1.map((e) => e.amountInr)}`);

    const s2 = await newSession('g01-two', 2);
    const v2 = await vault.getVault(s2.sessionId);
    const own2 = s2.goals.map((g) => v2.envelopes.find((e) => e.goalId === g.goal.id)?.amountInr);
    record('G01', '2 goals split ₹10/₹10', JSON.stringify(own2) === JSON.stringify([10, 10]), `amounts=${JSON.stringify(own2)}`);

    const s3 = await newSession('g01-three', 3);
    const v3 = await vault.getVault(s3.sessionId);
    const own3 = s3.goals.map((g) => v3.envelopes.find((e) => e.goalId === g.goal.id)?.amountInr);
    record('G01', '3 goals split ₹7/₹7/₹6 (earlier goals get remainder)', JSON.stringify(own3) === JSON.stringify([7, 7, 6]), `amounts=${JSON.stringify(own3)}`);

    const s5 = await newSession('g01-five', 5);
    const v5 = await vault.getVault(s5.sessionId);
    const own5 = s5.goals.map((g) => v5.envelopes.find((e) => e.goalId === g.goal.id)?.amountInr);
    record('G01', '5 goals split ₹4 each and sum to ₹20', own5.every((a) => a === 4) && own5.reduce((a, b) => a + b, 0) === 20, `amounts=${JSON.stringify(own5)}`);

    const s21 = await newSession('g01-many', 21);
    const v21 = await vault.getVault(s21.sessionId);
    const own21 = s21.goals.map((g) => v21.envelopes.find((e) => e.goalId === g.goal.id)?.amountInr ?? 0);
    const lockedRows = v21.envelopes.filter((e) => e.status === 'locked');
    record(
      'G01',
      '21 goals -> 20 funded ₹1 each + 21st has no row, no ₹0 locked row',
      own21.slice(0, 20).every((a) => a === 1) && own21[20] === 0 && lockedRows.length === 20 && lockedRows.every((e) => e.amountInr > 0) && lockedRows.reduce((sum, e) => sum + e.amountInr, 0) <= 20,
      `funded=${lockedRows.length} sum=${lockedRows.reduce((sum, e) => sum + e.amountInr, 0)} lastGoal=${own21[20]}`,
    );
  }

  // ---------- G02: sole envelope paid, then add goal ----------
  {
    const { sessionId, goals } = await newSession('g02', 1);
    const envA = goals[0].envelope;
    const unlocked = await prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, sessionId, envA.id));
    const added = await vault.createGoal(sessionId, { title: 'g02 goal B', category: 'study' });
    const v = await vault.getVault(sessionId);
    const todayRows = v.envelopes.filter((e) => e.dateIst === today && e.goalId === added.goal.id);
    const lockedEnvelope = await vault.getTodayLockedEnvelope(added.goal.id);
    record(
      'G02',
      'paid sole envelope then new goal -> envelope null, no minted stake',
      added.envelope === null && todayRows.length === 0 && lockedEnvelope === null && added.goal.dailyStakeInr === 0 && v.ledger.length === 2 && v.session.vaultLockedInr === 180 && v.session.vaultUnlockedInr === 20 && invariantOk(v.session),
      `envelope=${added.envelope} rows=${todayRows.length} stake=${added.goal.dailyStakeInr} locked=${v.session.vaultLockedInr}`,
    );
    const audit = await auditLedger(sessionId);
    record('G15', 'G02 ledger chain valid', audit.ok, audit.issues.join('; '));
    void unlocked;
  }

  // ---------- G03: rebalance after one envelope settles ----------
  {
    const { sessionId, goals } = await newSession('g03', 2);
    const envA = goals[0].envelope;
    const envB = goals[1].envelope;
    await prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, sessionId, envA.id));
    const added = await vault.createGoal(sessionId, { title: 'g03 goal C', category: 'study' });
    const v = await vault.getVault(sessionId);
    const a = v.envelopes.find((e) => e.id === envA.id);
    const b = v.envelopes.find((e) => e.id === envB.id);
    const c = v.envelopes.find((e) => e.goalId === added.goal.id);
    const lockedToday = v.envelopes.filter((e) => e.dateIst === today && e.status === 'locked');
    record(
      'G03',
      'settled envelope unchanged, remaining locked shares sum to remaining budget',
      a.status === 'unlocked' && a.amountInr === 10 && b.amountInr === 5 && c?.amountInr === 5 && lockedToday.reduce((s, e) => s + e.amountInr, 0) === 10 && v.session.vaultUnlockedInr === 10 && v.session.vaultLockedInr === 190 && v.ledger.filter((e) => e.type === 'unlock').length === 1 && invariantOk(v.session),
      `A=${a.status}/${a.amountInr} B=${b.amountInr} C=${c?.amountInr} locked=${v.session.vaultLockedInr}`,
    );
  }

  // ---------- G04: plan window cap (day 10 vs day 11) ----------
  {
    const { sessionId, goals } = await newSession('g04-cap', 1);
    const day0 = addDaysIst(today, -10); // day 1 = today-10, day 10 = yesterday, day 11 = today
    await backdateGoal({ sessionId, goal: goals[0].goal, envelopeId: goals[0].envelope.id, dateIst: day0 });
    await vault.settleDueEnvelopes(new Date());
    const before = await readSessionState(sessionId);
    const daily = before.envelopes.filter((e) => e.kind === 'DAILY');
    const forfeitEntries = before.ledger.filter((e) => e.type === 'FORFEIT');
    const cards = before.messages.filter((m) => m.cardType === 'recalibrate');
    const datesOk = daily.length === 10 && daily.every((e, index) => e.dateIst === addDaysIst(day0, index)) && daily.every((e) => e.status === 'FORFEITED' && e.amountInr === 20);
    record(
      'G04',
      'day-11 session materializes only 10 funded dates and forfeits them once',
      datesOk && forfeitEntries.length === 10 && before.session.vaultLockedInr === 0 && before.session.vaultForfeitedInr === 200 && before.session.consecutiveMisses === 10 && cards.length === 1 && invariantOk(before.session),
      `envelopes=${daily.length} dates=${daily[0]?.dateIst}..${daily[daily.length - 1]?.dateIst} forfeited=${before.session.vaultForfeitedInr} misses=${before.session.consecutiveMisses} cards=${cards.length}`,
    );
    // Vault read on day 11 must not create fresh day-11 envelope or rewards.
    const v = await vault.getVault(sessionId);
    const added = await vault.createGoal(sessionId, { title: 'g04 day11 goal', category: 'study' });
    record(
      'G04',
      'no day-11 envelope or stake after plan window ends',
      v.envelopes.length === 10 && added.envelope === null && v.session.vaultLockedInr === 0 && v.session.vaultForfeitedInr === 200,
      `envelopes=${v.envelopes.length} newGoalEnvelope=${added.envelope}`,
    );
    await vault.settleDueEnvelopes(new Date());
    const after = await readSessionState(sessionId);
    record('G04', 'second settlement adds no new forfeit/ledger/card', after.ledger.length === before.ledger.length && after.messages.filter((m) => m.cardType === 'recalibrate').length === 1, `ledger ${before.ledger.length}->${after.ledger.length}`);
  }

  // ---------- G04b: within plan window, materialize missed days and keep today's envelope ----------
  {
    const { sessionId, goals } = await newSession('g04b-window', 1);
    const day0 = addDaysIst(today, -5); // day 1 = today-5 ... day 5 = yesterday, day 6 = today
    await backdateGoal({ sessionId, goal: goals[0].goal, envelopeId: goals[0].envelope.id, dateIst: day0 });
    await vault.settleDueEnvelopes(new Date());
    const mid = await readSessionState(sessionId);
    const v = await vault.getVault(sessionId);
    const daily = v.envelopes.filter((e) => e.kind === 'daily');
    const forfeited = daily.filter((e) => e.status === 'forfeited');
    const lockedToday = daily.filter((e) => e.status === 'locked' && e.dateIst === today);
    record(
      'G04b',
      'missed days inside 10-day window materialize, forfeit, and today gets a fresh locked envelope',
      forfeited.length === 5 && forfeited.every((e, i) => e.dateIst === addDaysIst(day0, i) && e.amountInr === 20) && lockedToday.length === 1 && lockedToday[0].amountInr === 20 && v.session.vaultLockedInr === 100 && v.session.vaultForfeitedInr === 100 && v.session.consecutiveMisses === 5 && invariantOk(v.session),
      `forfeited=${forfeited.length} lockedToday=${lockedToday.length} locked=${v.session.vaultLockedInr} forfeited=${v.session.vaultForfeitedInr} misses=${v.session.consecutiveMisses}`,
    );
    void mid;
  }

  // ---------- G06: missed-day forfeit + delayed catch-up idempotent ----------
  {
    const { sessionId, goals } = await newSession('g06', 1);
    const day0 = addDaysIst(today, -3);
    await backdateGoal({ sessionId, goal: goals[0].goal, envelopeId: goals[0].envelope.id, dateIst: day0 });
    await prisma.session.update({ where: { id: sessionId }, data: { currentStreak: 4 } });
    await vault.settleDueEnvelopes(new Date());
    const s1 = await readSessionState(sessionId);
    const forfeits1 = s1.ledger.filter((e) => e.type === 'FORFEIT');
    record(
      'G06',
      '3 missed business days forfeited in date order once, streak resets, one recalibrate card',
      forfeits1.length === 3 && forfeits1.every((e, i) => e.amountInr === 20 && e.note === `Missed ${addDaysIst(day0, i)}`) && s1.session.vaultForfeitedInr === 60 && s1.session.vaultLockedInr === 140 && s1.session.currentStreak === 0 && s1.session.consecutiveMisses === 3 && s1.messages.filter((m) => m.cardType === 'recalibrate').length === 1 && invariantOk(s1.session),
      `forfeits=${forfeits1.length} locked=${s1.session.vaultLockedInr} forfeited=${s1.session.vaultForfeitedInr} misses=${s1.session.consecutiveMisses}`,
    );
    await vault.getVault(sessionId); // creates today's locked envelope
    const before = await readSessionState(sessionId);
    await vault.settleDueEnvelopes(new Date());
    const after = await readSessionState(sessionId);
    record(
      'G06',
      'duplicate settlement later is idempotent (no double forfeit, no extra card)',
      after.ledger.length === before.ledger.length && after.session.vaultForfeitedInr === 60 && after.messages.filter((m) => m.cardType === 'recalibrate').length === 1,
      `ledger ${before.ledger.length}->${after.ledger.length} cards=${after.messages.filter((m) => m.cardType === 'recalibrate').length}`,
    );
  }

  // ---------- G07: duplicate cron concurrency + cutoff settlement vs verification race ----------
  {
    const { sessionId, goals } = await newSession('g07-cron', 1);
    const day0 = addDaysIst(today, -2);
    await backdateGoal({ sessionId, goal: goals[0].goal, envelopeId: goals[0].envelope.id, dateIst: day0 });
    await Promise.all([vault.settleDueEnvelopes(new Date()), vault.settleDueEnvelopes(new Date())]);
    const state = await readSessionState(sessionId);
    const forfeits = state.ledger.filter((e) => e.type === 'FORFEIT');
    const cards = state.messages.filter((m) => m.cardType === 'recalibrate');
    record(
      'G07',
      'two concurrent settlement sweeps -> one terminal state per envelope, single card',
      forfeits.length === 2 && forfeits.reduce((s, e) => s + e.amountInr, 0) === 40 && state.session.vaultForfeitedInr === 40 && state.session.vaultLockedInr === 160 && cards.length === 1 && invariantOk(state.session),
      `forfeits=${forfeits.length} cards=${cards.length} forfeited=${state.session.vaultForfeitedInr}`,
    );
    const audit = await auditLedger(sessionId);
    record('G15', 'G07 concurrent cron ledger chain valid', audit.ok, audit.issues.join('; '));

    let raceOk = true;
    const raceDetails = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const race = await newSession(`g07-race-${attempt}`, 1);
      const yesterday = addDaysIst(today, -1);
      await backdateGoal({ sessionId: race.sessionId, goal: race.goals[0].goal, envelopeId: race.goals[0].envelope.id, dateIst: yesterday });
      const envId = race.goals[0].envelope.id;
      const results = await Promise.allSettled([
        prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, race.sessionId, envId)),
        vault.settleDueEnvelopes(new Date()),
      ]);
      const st = await readSessionState(race.sessionId);
      const envelope = st.envelopes.find((e) => e.id === envId);
      const movements = st.ledger.filter((e) => e.type === 'UNLOCK' || e.type === 'FORFEIT');
      const ok =
        results[1].status === 'fulfilled' &&
        ['UNLOCKED', 'FORFEITED'].includes(envelope.status) &&
        movements.length === 1 &&
        movements[0].type === (envelope.status === 'UNLOCKED' ? 'UNLOCK' : 'FORFEIT') &&
        st.ledger.length === 2 &&
        invariantOk(st.session) &&
        (envelope.status === 'UNLOCKED'
          ? st.session.vaultUnlockedInr === 20 && st.session.vaultLockedInr === 180
          : st.session.vaultForfeitedInr === 20 && st.session.vaultLockedInr === 180);
      const auditRace = await auditLedger(race.sessionId);
      if (!ok || !auditRace.ok) raceOk = false;
      raceDetails.push(`${envelope.status}(unlock:${results[0].status},ledger:${st.ledger.length},audit:${auditRace.ok})`);
    }
    record('G07', 'settlement vs verification race -> exactly one terminal state and one ledger effect', raceOk, raceDetails.join(', '));
  }

  // ---------- G08: two trailing missed days with multi-goal dates ----------
  {
    const { sessionId, goals } = await newSession('g08', 3);
    const day0 = addDaysIst(today, -2);
    for (const g of goals) {
      await backdateGoal({ sessionId, goal: g.goal, envelopeId: g.envelope.id, dateIst: day0 });
    }
    await vault.settleDueEnvelopes(new Date());
    const state = await readSessionState(sessionId);
    const daily = state.envelopes.filter((e) => e.kind === 'DAILY');
    const forfeits = state.ledger.filter((e) => e.type === 'FORFEIT');
    const cards = state.messages.filter((m) => m.cardType === 'recalibrate');
    const day0Total = daily.filter((e) => e.dateIst === day0).reduce((s, e) => s + e.amountInr, 0);
    const day1Total = daily.filter((e) => e.dateIst === addDaysIst(day0, 1)).reduce((s, e) => s + e.amountInr, 0);
    record(
      'G08',
      'two trailing missed dates with 3 goals -> 2 misses (by date), 6 forfeits, one recalibrate card',
      daily.length === 6 && day0Total === 20 && day1Total === 20 && forfeits.length === 6 && forfeits.reduce((s, e) => s + e.amountInr, 0) === 40 && state.session.consecutiveMisses === 2 && cards.length === 1 && state.session.vaultLockedInr === 160 && state.session.vaultForfeitedInr === 40 && invariantOk(state.session),
      `envelopes=${daily.length} dayTotals=${day0Total}/${day1Total} forfeits=${forfeits.length} misses=${state.session.consecutiveMisses} cards=${cards.length}`,
    );
    // keep sessionId for keep_going recalibration check below
    globalThis.__g08 = { sessionId, ledgerBefore: state.ledger.length };
  }

  // ---------- G09/G10: recalibrate shrink_goal / update_diagnosis / keep_going ----------
  {
    const { sessionId, goals } = await newSession('g09', 2);
    const day0 = addDaysIst(today, -2);
    for (const g of goals) {
      await backdateGoal({ sessionId, goal: g.goal, envelopeId: g.envelope.id, dateIst: day0 });
    }
    await vault.settleDueEnvelopes(new Date());
    await vault.getVault(sessionId); // create today's 2 locked envelopes from budget 20
    const before = await readSessionState(sessionId);
    const todayBefore = before.envelopes.filter((e) => e.dateIst === today).map((e) => e.amountInr).sort((a, b) => a - b);
    const ledgerCount = before.ledger.length;
    const shrunk = await vault.recalibrate(sessionId, { action: 'shrink_goal' });
    const mid = await readSessionState(sessionId);
    const todayMid = mid.envelopes.filter((e) => e.dateIst === today).map((e) => e.amountInr);
    record(
      'G09',
      'shrink_goal defaults to 75%, resets misses, resplits only open envelopes, preserves settled/history',
      before.session.consecutiveMisses === 2 && todayBefore.join(',') === '10,10' && shrunk.dailyBudgetInr === 15 && shrunk.consecutiveMisses === 0 && todayMid.length === 2 && todayMid.reduce((s, a) => s + a, 0) === 15 && mid.ledger.length === ledgerCount && mid.session.vaultLockedInr === before.session.vaultLockedInr && mid.session.vaultForfeitedInr === before.session.vaultForfeitedInr && invariantOk(mid.session),
      `misses ${before.session.consecutiveMisses}->${shrunk.consecutiveMisses} budget=${shrunk.dailyBudgetInr} today=${todayMid.join('/')} locked=${mid.session.vaultLockedInr}`,
    );
    const minInput = await vault.recalibrate(sessionId, { action: 'shrink_goal', newDailyBudgetInr: 1 });
    const afterMin = await readSessionState(sessionId);
    const todayMin = afterMin.envelopes.filter((e) => e.dateIst === today).map((e) => e.amountInr);
    record(
      'G09',
      'shrink_goal below minimum clamps to ₹5 and keeps totals',
      minInput.dailyBudgetInr === MIN_DAILY_BUDGET_INR && minInput.dailyBudgetInr === 5 && todayMin.reduce((s, a) => s + a, 0) === 5 && afterMin.session.vaultLockedInr === 160 && afterMin.session.vaultForfeitedInr === 40 && invariantOk(afterMin.session),
      `budget=${minInput.dailyBudgetInr} today=${todayMin.join('/')} locked=${afterMin.session.vaultLockedInr}`,
    );
    // Settle one of today's shrunk envelopes, then shrink_goal again: settled share stays, remainder resplit.
    const envToday = afterMin.envelopes.filter((e) => e.dateIst === today).sort((a, b) => b.amountInr - a.amountInr || a.createdAt - b.createdAt);
    const settledEnv = envToday[0];
    await prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, sessionId, settledEnv.id));
    const afterUnlock = await readSessionState(sessionId);
    const ledgerAfterUnlock = afterUnlock.ledger.length;
    const shrunkAgain = await vault.recalibrate(sessionId, { action: 'shrink_goal', newDailyBudgetInr: 100 });
    const final = await readSessionState(sessionId);
    const settledFinal = final.envelopes.find((e) => e.id === settledEnv.id);
    const openToday = final.envelopes.filter((e) => e.dateIst === today && e.id !== settledEnv.id);
    record(
      'G09',
      'shrink_goal after partial settlement keeps settled entry and caps budget at current, no ledger rewrite',
      shrunkAgain.dailyBudgetInr === 5 && settledFinal.status === 'UNLOCKED' && settledFinal.amountInr === settledEnv.amountInr && openToday.reduce((s, e) => s + e.amountInr, 0) === 5 - settledEnv.amountInr && final.ledger.length === ledgerAfterUnlock && final.session.vaultUnlockedInr === settledEnv.amountInr && final.session.vaultLockedInr === 160 - settledEnv.amountInr && final.session.vaultForfeitedInr === 40 && invariantOk(final.session),
      `settled=${settledEnv.amountInr} open=${openToday.map((e) => e.amountInr).join('/')} budget=${shrunkAgain.dailyBudgetInr} unlocked=${final.session.vaultUnlockedInr} locked=${final.session.vaultLockedInr}`,
    );
    const audit = await auditLedger(sessionId);
    record('G15', 'G09 ledger chain valid after settlement + recalibration', audit.ok, audit.issues.join('; '));
  }
  {
    // G10: update_diagnosis + keep_going reset misses without ledger changes; invalid type fails.
    const g08 = globalThis.__g08;
    const before = await readSessionState(g08.sessionId);
    const kept = await vault.recalibrate(g08.sessionId, { action: 'keep_going' });
    const afterKeep = await readSessionState(g08.sessionId);
    record(
      'G10',
      'keep_going resets misses, keeps plan and ledger unchanged',
      before.session.consecutiveMisses === 2 && kept.consecutiveMisses === 0 && kept.dailyBudgetInr === 20 && afterKeep.ledger.length === before.ledger.length && afterKeep.session.vaultLockedInr === before.session.vaultLockedInr && afterKeep.session.vaultForfeitedInr === before.session.vaultForfeitedInr,
      `misses ${before.session.consecutiveMisses}->${kept.consecutiveMisses} ledger ${before.ledger.length}->${afterKeep.ledger.length}`,
    );
    await prisma.session.update({ where: { id: g08.sessionId }, data: { consecutiveMisses: 2 } });
    const invalid = await expectErrorCode(
      () => vault.recalibrate(g08.sessionId, { action: 'update_diagnosis', procrastinationType: 'nonsense' }),
      'VALIDATION_FAILED',
    );
    const afterInvalid = await readSessionState(g08.sessionId);
    record('G10', 'update_diagnosis rejects invalid type without mutation', invalid.ok && afterInvalid.session.consecutiveMisses === 2 && afterInvalid.session.procrastinationType === null, `got=${invalid.got}`);
    const updated = await vault.recalibrate(g08.sessionId, { action: 'update_diagnosis', procrastinationType: 'perfectionism' });
    const afterUpdate = await readSessionState(g08.sessionId);
    record(
      'G10',
      'update_diagnosis validates type, stores it, resets misses, ledger unchanged',
      updated.procrastinationType === 'perfectionism' && updated.consecutiveMisses === 0 && afterUpdate.ledger.length === before.ledger.length && afterUpdate.session.vaultLockedInr === before.session.vaultLockedInr,
      `type=${updated.procrastinationType} misses=${updated.consecutiveMisses}`,
    );
  }

  // ---------- G11: downscale accept, decline, repeat, second offer ----------
  {
    const { sessionId, goals } = await newSession('g11', 1);
    const goalId = goals[0].goal.id;
    const envId = goals[0].envelope.id;
    const firstOffer = await vault.offerDownscale(goalId, 'mini 2 pages');
    const declined = await vault.respondDownscale(sessionId, envId, false);
    const acceptWithoutOffer = await expectErrorCode(() => vault.respondDownscale(sessionId, envId, true), 'INVALID_STATE');
    const offerAgain = await vault.offerDownscale(goalId, 'mini 1 page');
    const accepted = await vault.respondDownscale(sessionId, envId, true);
    const secondOffer = await vault.offerDownscale(goalId, 'mini different');
    const acceptedTwice = await vault.respondDownscale(sessionId, envId, true);
    const v = await vault.getVault(sessionId);
    record(
      'G11',
      'decline clears offer, accept without offer fails, duplicate accept idempotent, second offer blocked',
      Boolean(firstOffer) && declined.accepted === false && declined.envelope.miniGoal === null && acceptWithoutOffer.ok && Boolean(offerAgain) && accepted.accepted === true && accepted.envelope.miniGoal === 'mini 1 page' && accepted.envelope.downscaleAccepted === true && secondOffer === null && acceptedTwice.accepted === true && acceptedTwice.miniGoal === 'mini 1 page' && v.session.vaultLockedInr === 200 && v.session.vaultUnlockedInr === 0 && v.ledger.length === 1 && invariantOk(v.session),
      `offer1=${Boolean(firstOffer)} declineMini=${declined.envelope.miniGoal} acceptErr=${acceptWithoutOffer.got} secondOffer=${secondOffer} budget=${v.session.vaultLockedInr}`,
    );
  }

  // ---------- G12: downscale unlocks min(10, share) and rolls remainder to buffer ----------
  {
    const envB = await (async () => {
      const two = await newSession('g12-two', 2);
      const env = two.goals[0].envelope;
      await vault.offerDownscale(two.goals[0].goal.id, 'mini');
      await vault.respondDownscale(two.sessionId, env.id, true);
      const res = await prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, two.sessionId, env.id));
      const st = await readSessionState(two.sessionId);
      const envAfter = st.envelopes.find((e) => e.id === env.id);
      const buffers = st.envelopes.filter((e) => e.kind === 'BUFFER');
      record(
        'G12',
        '₹10 share downscale -> unlock ₹10, rollover ₹0, no buffer',
        res.unlockedInr === 10 && res.rolledOverInr === 0 && envAfter.status === 'PARTIAL_DOWNSCALE' && buffers.length === 0 && st.session.vaultUnlockedInr === 10 && st.session.vaultLockedInr === 190 && st.ledger.some((e) => e.type === 'DOWNSCALE_UNLOCK' && e.amountInr === 10) && !st.ledger.some((e) => e.type === 'ROLLOVER') && invariantOk(st.session),
        `unlock=${res.unlockedInr} rollover=${res.rolledOverInr} buffers=${buffers.length}`,
      );
      const audit = await auditLedger(two.sessionId);
      record('G15', 'G12 ₹10 ledger chain valid', audit.ok, audit.issues.join('; '));
      return envAfter;
    })();
    void envB;
    const three = await newSession('g12-three', 3);
    const share7id = three.goals[0].envelope.id;
    const share7 = await prisma.dailyEnvelope.findUnique({ where: { id: share7id } });
    await vault.offerDownscale(three.goals[0].goal.id, 'mini');
    await vault.respondDownscale(three.sessionId, share7.id, true);
    const res7 = await prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, three.sessionId, share7.id));
    const st7 = await readSessionState(three.sessionId);
    record(
      'G12',
      '₹7 share downscale -> unlock ₹7, rollover ₹0, no buffer',
      share7.amountInr === 7 && res7.unlockedInr === 7 && res7.rolledOverInr === 0 && st7.session.vaultUnlockedInr === 7 && st7.session.vaultLockedInr === 193 && st7.envelopes.filter((e) => e.kind === 'BUFFER').length === 0 && invariantOk(st7.session),
      `share=${share7.amountInr} unlock=${res7.unlockedInr} rollover=${res7.rolledOverInr}`,
    );

    // ₹20 sole-envelope downscale -> unlock 10, rollover 10 into locked BUFFER.
    const one = await newSession('g12-twenty', 1);
    const env20 = one.goals[0].envelope;
    await vault.offerDownscale(one.goals[0].goal.id, 'mini 2 pages');
    await vault.respondDownscale(one.sessionId, env20.id, true);
    const res20 = await prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, one.sessionId, env20.id));
    const st20 = await readSessionState(one.sessionId);
    const envAfter = st20.envelopes.find((e) => e.id === env20.id);
    const buffers = st20.envelopes.filter((e) => e.kind === 'BUFFER');
    const rolloverEntries = st20.ledger.filter((e) => e.type === 'ROLLOVER');
    record(
      'G12',
      '₹20 downscale -> unlock ₹10 + rollover ₹10 into buffer (ledger + balances invariant)',
      res20.unlockedInr === 10 && res20.rolledOverInr === 10 && envAfter.status === 'PARTIAL_DOWNSCALE' && buffers.length === 1 && buffers[0].status === 'LOCKED' && buffers[0].amountInr === 10 && buffers[0].goalId === null && rolloverEntries.length === 1 && rolloverEntries[0].amountInr === 10 && rolloverEntries[0].envelopeId === buffers[0].id && st20.session.vaultUnlockedInr === 10 && st20.session.vaultLockedInr === 190 && invariantOk(st20.session),
      `unlock=${res20.unlockedInr} rollover=${res20.rolledOverInr} buffer=${buffers[0]?.amountInr}/${buffers[0]?.status} locked=${st20.session.vaultLockedInr}`,
    );
    // G13: replay cannot roll over twice; buffer stays locked (no redemption path exposed).
    const replay = await expectErrorCode(
      () => prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, one.sessionId, env20.id)),
      'INVALID_STATE',
    );
    const st13 = await readSessionState(one.sessionId);
    const bufferAfter = st13.envelopes.find((e) => e.kind === 'BUFFER');
    record(
      'G13',
      'replay after downscale rejected; buffer rollover counted once and stays locked',
      replay.ok && bufferAfter.amountInr === 10 && bufferAfter.status === 'LOCKED' && st13.ledger.filter((e) => e.type === 'ROLLOVER').length === 1 && st13.ledger.length === st20.ledger.length && st13.session.vaultLockedInr === 190 && st13.session.vaultUnlockedInr === 10 && invariantOk(st13.session),
      `replay=${replay.got} buffer=${bufferAfter.amountInr}/${bufferAfter.status} rollovers=${st13.ledger.filter((e) => e.type === 'ROLLOVER').length}`,
    );
    const audit = await auditLedger(one.sessionId, { tamperCopy: true });
    record('G15', 'G13 ledger chain valid; tampered copy rejected; DB untouched', audit.ok, audit.issues.join('; '));
  }

  // ---------- G14: streak by qualifying business date ----------
  {
    const { sessionId, goals } = await newSession('g14', 2);
    const u1 = await prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, sessionId, goals[0].envelope.id));
    const u2 = await prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, sessionId, goals[1].envelope.id));
    record(
      'G14',
      'two funded goals on one day advance streak once; vault/receipts match settlements',
      u1.session.currentStreak === 1 && u2.session.currentStreak === 1 && u2.session.vaultUnlockedInr === 20 && u2.session.vaultLockedInr === 180 && invariantOk(u2.session),
      `streak=${u1.session.currentStreak}/${u2.session.currentStreak} unlocked=${u2.session.vaultUnlockedInr} locked=${u2.session.vaultLockedInr}`,
    );
    // Simulate next business day: previous settled envelopes move to yesterday, today's envelope unlocks.
    const yesterday = addDaysIst(today, -1);
    await prisma.dailyEnvelope.updateMany({ where: { id: { in: [goals[0].envelope.id, goals[1].envelope.id] } }, data: { dateIst: yesterday } });
    const v = await vault.getVault(sessionId); // sync creates today's envelopes ₹10/₹10
    const todayLocked = v.envelopes.filter((e) => e.dateIst === today && e.status === 'locked');
    const u3 = await prisma.$transaction((tx) => vault.unlockForVerifiedProof(tx, sessionId, todayLocked[0].id));
    const ledgerAudit = await auditLedger(sessionId);
    record(
      'G14',
      'next business day settlement advances streak to 2',
      todayLocked.length === 2 && todayLocked[0].amountInr === 10 && u3.session.currentStreak === 2 && u3.session.vaultUnlockedInr === 30 && u3.session.vaultLockedInr === 170 && ledgerAudit.ok,
      `todayRows=${todayLocked.map((e) => e.amountInr).join('/')} streak=${u3.session.currentStreak} unlocked=${u3.session.vaultUnlockedInr} audit=${ledgerAudit.ok}`,
    );
  }

  // ---------- G05: business-date boundary 02:59:59.999 -> 03:00:00 IST, month/year/leap crossing ----------
  {
    const boundary = [
      ['2026-12-31T21:29:59.999Z', '2026-12-31'],
      ['2026-12-31T21:30:00.000Z', '2027-01-01'],
      ['2027-02-27T21:29:59.999Z', '2027-02-27'],
      ['2027-02-27T21:30:00.000Z', '2027-02-28'],
      ['2027-02-28T21:29:59.999Z', '2027-02-28'],
      ['2027-02-28T21:30:00.000Z', '2027-03-01'],
      ['2028-02-29T21:29:59.999Z', '2028-02-29'],
      ['2028-02-29T21:30:00.000Z', '2028-03-01'],
    ];
    const bad = boundary.filter(([iso, expected]) => istDateKey(new Date(iso)) !== expected);
    const daysOk =
      addDaysIst('2026-12-31', 1) === '2027-01-01' &&
      addDaysIst('2027-02-28', 1) === '2027-03-01' &&
      addDaysIst('2028-02-28', 1) === '2028-02-29' &&
      addDaysIst('2028-02-29', 1) === '2028-03-01';
    record('G05', 'istDateKey boundary at 03:00 IST across month/year/leap + addDaysIst', bad.length === 0 && daysOk, bad.length ? `bad=${JSON.stringify(bad)}` : `checked=${boundary.length}`);

    // DB settlement boundary: envelope dated 2026-12-31 stays locked at 03:00 IST on Dec 31
    // (which is 2027-01-01 02:59:59.999 IST), forfeits exactly once at 03:00:00 IST Jan 1.
    const { sessionId, goals } = await newSession('g05-boundary', 1);
    await backdateGoal({ sessionId, goal: goals[0].goal, envelopeId: goals[0].envelope.id, dateIst: '2026-12-31' });
    await vault.settleDueEnvelopes(new Date('2027-01-01T02:59:59.999+05:30'));
    const beforeCutoff = await readSessionState(sessionId);
    const beforeEnv = beforeCutoff.envelopes.find((e) => e.id === goals[0].envelope.id);
    await vault.settleDueEnvelopes(new Date('2027-01-01T03:00:00.000+05:30'));
    const afterCutoff = await readSessionState(sessionId);
    const afterEnv = afterCutoff.envelopes.find((e) => e.id === goals[0].envelope.id);
    const forfeits = afterCutoff.ledger.filter((e) => e.type === 'FORFEIT');
    await vault.settleDueEnvelopes(new Date('2027-01-01T03:00:00.000+05:30'));
    const again = await readSessionState(sessionId);
    record(
      'G05',
      'envelope dated Dec 31 stays locked before 03:00 IST Jan 1 and forfeits once at cutoff',
      beforeEnv.status === 'LOCKED' && beforeCutoff.session.vaultLockedInr === 200 && afterEnv.status === 'FORFEITED' && forfeits.length === 1 && forfeits[0].amountInr === 20 && afterCutoff.session.vaultLockedInr === 180 && afterCutoff.session.vaultForfeitedInr === 20 && again.ledger.length === afterCutoff.ledger.length && invariantOk(afterCutoff.session) && invariantOk(again.session),
      `before=${beforeEnv.status}/${beforeCutoff.session.vaultLockedInr} after=${afterEnv.status} forfeits=${forfeits.length} locked=${afterCutoff.session.vaultLockedInr} forfeited=${afterCutoff.session.vaultForfeitedInr}`,
    );
    const audit = await auditLedger(sessionId);
    record('G15', 'G05 boundary ledger chain valid', audit.ok, audit.issues.join('; '));
  }

  // ---------- G15: global audit over every session in the test DB ----------
  {
    const sessions = await prisma.session.findMany({ select: { id: true } });
    const failures = [];
    for (const { id } of sessions) {
      const audit = await auditLedger(id);
      if (!audit.ok) failures.push(`${id}: ${audit.issues.join(', ')}`);
    }
    record('G15', `all ${sessions.length} test sessions: ledger hash chain, replay balances, invariant`, failures.length === 0, failures.slice(0, 3).join(' | '));
  }

  const failed = cases.filter((c) => !c.pass);
  const report = {
    generatedAt: new Date().toISOString(),
    commit: process.env.GIT_COMMIT || null,
    environment: 'isolated disposable Postgres database via direct VaultService (no HTTP)',
    provider: 'deterministic',
    totals: { cases: cases.length, passed: cases.length - failed.length, failed: failed.length },
    cases,
  };
  const reportFlag = process.argv.indexOf('--report');
  if (reportFlag >= 0 && process.argv[reportFlag + 1]) {
    const reportPath = resolve(process.argv[reportFlag + 1]);
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`Report: ${reportPath}`);
  }
  console.log(`DB-clock E2E: ${report.totals.passed}/${report.totals.cases} passed, ${failed.length} failed.`);
  if (failed.length) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error('FATAL', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
