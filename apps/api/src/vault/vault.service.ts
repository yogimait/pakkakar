import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  DailyEnvelope,
  GoalCategory,
  Prisma,
  Session,
} from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import { addDaysIst, daysBetweenIst, istDateKey } from '../common/ist';
import { detectLanguageFromText } from '../common/language';
import { LocalizationService } from '../common/localization.service';
import {
  toEnvelopeDto,
  toGoalDto,
  toLedgerDto,
  toSessionDto,
} from '../common/mappers';
import { PrismaService } from '../common/prisma.service';
import { isSupportedLanguage } from '../sarvam/sarvam.types';
import {
  applyVaultMovement,
  assertVaultInvariant,
  dailyBudgetForDay,
  GENESIS_HASH,
  hashLedgerEntry,
  LedgerHashPayload,
  LedgerMovement,
  splitDailyBudget,
  VaultBalances,
} from './ledger.logic';

export const DEFAULT_DEPOSIT_INR = 200;
export const DEFAULT_DAILY_BUDGET_INR = 20;
export const DEFAULT_DURATION_DAYS = 10;
export const MIN_DAILY_BUDGET_INR = 5;
export const DOWNSCALE_UNLOCK_INR = 10;

const CATEGORY_MAP: Record<string, GoalCategory> = {
  reading: 'READING',
  cleaning: 'CLEANING',
  fitness: 'FITNESS',
  study: 'STUDY',
  custom: 'CUSTOM',
};

const PROCRASTINATION_TYPES = ['blank_page_freeze', 'overwhelm', 'distraction_loop', 'perfectionism'];

type Tx = Prisma.TransactionClient;

interface LedgerInput {
  type: LedgerMovement;
  amountInr: number;
  goalId?: string | null;
  envelopeId?: string | null;
  note?: string;
  createdAt?: Date;
}

@Injectable()
export class VaultService {
  private readonly logger = new Logger(VaultService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly localization: LocalizationService,
  ) {}

  private balancesOf(session: Session): VaultBalances {
    return {
      lockedInr: session.vaultLockedInr,
      unlockedInr: session.vaultUnlockedInr,
      forfeitedInr: session.vaultForfeitedInr,
    };
  }

  /** Serializes wallet writers per session before their first read (cron, proofs, goals). */
  private async lockSession(tx: Tx, sessionId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${sessionId}))`;
  }

  async appendLedger(
    tx: Tx,
    session: Session,
    input: LedgerInput,
  ): Promise<{ session: Session }> {
    const validTypes: LedgerMovement[] = ['DEPOSIT', 'UNLOCK', 'DOWNSCALE_UNLOCK', 'ROLLOVER', 'FORFEIT'];
    if (!validTypes.includes(input.type)) {
      throw new AppException('VALIDATION_FAILED', 'Unknown ledger movement type.');
    }
    await this.lockSession(tx, session.id);
    const fresh = await tx.session.findUnique({ where: { id: session.id } });
    if (!fresh) throw new AppException('SESSION_NOT_FOUND');
    const next = applyVaultMovement(this.balancesOf(fresh), input.type, input.amountInr);
    assertVaultInvariant(next, fresh.depositInr);
    const previousHash = fresh.ledgerHeadHash ?? GENESIS_HASH;
    const createdAt = input.createdAt ?? new Date();
    const payload: LedgerHashPayload = {
      sessionId: fresh.id,
      type: input.type,
      amountInr: input.amountInr,
      goalId: input.goalId ?? null,
      envelopeId: input.envelopeId ?? null,
      lockedAfterInr: next.lockedInr,
      unlockedAfterInr: next.unlockedInr,
      forfeitedAfterInr: next.forfeitedInr,
      createdAtIso: createdAt.toISOString(),
    };
    const entryHash = hashLedgerEntry(previousHash, payload);
    await tx.vaultLedgerEntry.create({
      data: {
        sessionId: fresh.id,
        goalId: input.goalId ?? null,
        envelopeId: input.envelopeId ?? null,
        type: input.type as never,
        amountInr: input.amountInr,
        lockedAfterInr: next.lockedInr,
        unlockedAfterInr: next.unlockedInr,
        forfeitedAfterInr: next.forfeitedInr,
        prevHash: previousHash,
        entryHash,
        note: input.note ?? null,
        createdAt,
      },
    });
    const updated = await tx.session.update({
      where: { id: fresh.id },
      data: {
        vaultLockedInr: next.lockedInr,
        vaultUnlockedInr: next.unlockedInr,
        vaultForfeitedInr: next.forfeitedInr,
        ledgerHeadHash: entryHash,
      },
    });
    return { session: updated };
  }

  async createSession(input: {
    name?: string;
    preferredLanguage?: string;
    ownerId?: string;
    isDemo?: boolean;
  }): Promise<ReturnType<typeof toSessionDto>> {
    const language = input.preferredLanguage === undefined ? 'hi-IN' : input.preferredLanguage;
    if (!isSupportedLanguage(language)) {
      throw new AppException('VALIDATION_FAILED', 'preferredLanguage is not one of the supported languages.');
    }
    const ownerId = input.ownerId?.trim() || null;
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.session.create({
        data: {
          name: input.name?.trim() || null,
          ownerId,
          preferredLanguage: language,
          isDemo: input.isDemo ?? false,
          depositInr: DEFAULT_DEPOSIT_INR,
          dailyBudgetInr: DEFAULT_DAILY_BUDGET_INR,
          durationDays: DEFAULT_DURATION_DAYS,
        },
      });
      const { session } = await this.appendLedger(tx, created, {
        type: 'DEPOSIT',
        amountInr: created.depositInr,
        note: 'Simulated deposit locked',
      });
      return toSessionDto(session);
    });
  }

  private async requireSession(client: PrismaService | Tx, sessionId: string): Promise<Session> {
    const session = await client.session.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppException('SESSION_NOT_FOUND');
    return session;
  }

  /**
   * Creates/splits today's daily envelopes for active goals. Only LOCKED envelopes are
   * rebalanced; zero-share goals get no envelope; no new envelopes are created after the
   * funded plan window (durationDays from the first envelope date) ends.
   */
  async syncTodayEnvelopes(tx: Tx, session: Session, dateIst: string = istDateKey()): Promise<DailyEnvelope[]> {
    const existingToday = await tx.dailyEnvelope.findMany({
      where: { sessionId: session.id, dateIst, kind: 'DAILY' },
    });
    const goals = await tx.goal.findMany({
      where: { sessionId: session.id, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });
    if (!goals.length) return existingToday;

    const distinctDates = await tx.dailyEnvelope.findMany({
      where: { sessionId: session.id, kind: 'DAILY' },
      select: { dateIst: true },
      distinct: ['dateIst'],
      orderBy: { dateIst: 'asc' },
    });
    const planStart = distinctDates[0]?.dateIst ?? dateIst;
    const planEnd = addDaysIst(planStart, session.durationDays - 1);
    const hasToday = distinctDates.some((row) => row.dateIst === dateIst);
    if (!hasToday && distinctDates.length > 0 && dateIst > planEnd) {
      return existingToday;
    }

    const byGoal = new Map<string, DailyEnvelope>();
    for (const envelope of existingToday) {
      if (envelope.goalId) byGoal.set(envelope.goalId, envelope);
    }
    const activeEnvelopes = goals
      .map((goal) => byGoal.get(goal.id))
      .filter((envelope): envelope is DailyEnvelope => Boolean(envelope));
    const settledInr = activeEnvelopes
      .filter((envelope) => envelope.status !== 'LOCKED')
      .reduce((sum, envelope) => sum + envelope.amountInr, 0);
    const dayIndex = Math.max(0, Math.min(session.durationDays - 1, daysBetweenIst(planStart, dateIst)));
    const dayBudget = dailyBudgetForDay(
      session.dailyBudgetInr,
      session.durationDays,
      dayIndex,
      session.planRemainderInr,
    );
    const remainingBudget = Math.max(0, dayBudget - settledInr);
    const lockedExisting = activeEnvelopes.filter((envelope) => envelope.status === 'LOCKED');
    const missingGoals = goals.filter((goal) => !byGoal.has(goal.id));
    const shares = splitDailyBudget(remainingBudget, lockedExisting.length + missingGoals.length);
    let slot = 0;
    for (const envelope of lockedExisting) {
      const share = shares[slot] ?? 0;
      slot += 1;
      if (envelope.amountInr !== share) {
        await tx.dailyEnvelope.update({ where: { id: envelope.id }, data: { amountInr: share } });
        envelope.amountInr = share;
      }
    }
    for (const goal of missingGoals) {
      const share = shares[slot] ?? 0;
      slot += 1;
      if (share <= 0) continue;
      const created = await tx.dailyEnvelope.create({
        data: {
          sessionId: session.id,
          goalId: goal.id,
          dateIst,
          amountInr: share,
          status: 'LOCKED',
          kind: 'DAILY',
        },
      });
      byGoal.set(goal.id, created);
    }
    return [...byGoal.values()];
  }

  async ensureTodayEnvelopes(sessionId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockSession(tx, sessionId);
      const session = await this.requireSession(tx, sessionId);
      await this.syncTodayEnvelopes(tx, session, istDateKey());
    });
  }

  async getSession(sessionId: string): Promise<ReturnType<typeof toSessionDto>> {
    const session = await this.requireSession(this.prisma, sessionId);
    return toSessionDto(session);
  }

  async createGoal(
    sessionId: string,
    input: { title: string; category?: string; proofRule?: string; language?: string },
  ): Promise<{ goal: ReturnType<typeof toGoalDto>; envelope: ReturnType<typeof toEnvelopeDto> | null; session: ReturnType<typeof toSessionDto> }> {
    const title = input.title?.trim();
    if (!title) throw new AppException('VALIDATION_FAILED', 'Goal title is required.');
    const categoryKey = (input.category ?? 'custom').trim().toLowerCase();
    const category = CATEGORY_MAP[categoryKey];
    if (!category) throw new AppException('VALIDATION_FAILED', 'category must be reading, cleaning, fitness, study, or custom.');
    const today = istDateKey();
    return this.prisma.$transaction(async (tx) => {
      await this.lockSession(tx, sessionId);
      const session = await this.requireSession(tx, sessionId);
      const cleanTitle = title.slice(0, 160);
      const goal = await tx.goal.create({
        data: {
          sessionId,
          title: cleanTitle,
          sourceTitle: cleanTitle,
          sourceLanguage: input.language ?? detectLanguageFromText(cleanTitle),
          category,
          proofRule: input.proofRule?.trim()?.slice(0, 400) || 'A fresh photo or short voice note showing the finished work.',
          dailyStakeInr: 0,
        },
      });
      const envelopes = await this.syncTodayEnvelopes(tx, session, today);
      const mine = envelopes.find((envelope) => envelope.goalId === goal.id) ?? null;
      const updatedGoal = mine
        ? await tx.goal.update({ where: { id: goal.id }, data: { dailyStakeInr: mine.amountInr } })
        : goal;
      const refreshed = await this.requireSession(tx, sessionId);
      return {
        goal: toGoalDto(updatedGoal),
        envelope: mine ? toEnvelopeDto(mine) : null,
        session: toSessionDto(refreshed),
      };
    });
  }

  async getVault(sessionId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockSession(tx, sessionId);
      const existing = await this.requireSession(tx, sessionId);
      await this.syncTodayEnvelopes(tx, existing, istDateKey());
      const session = await this.requireSession(tx, sessionId);
      const [goals, envelopes, ledger] = await Promise.all([
        tx.goal.findMany({ where: { sessionId }, orderBy: { createdAt: 'asc' } }),
        tx.dailyEnvelope.findMany({
          where: { sessionId },
          orderBy: [{ dateIst: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
        }),
        tx.vaultLedgerEntry.findMany({
          where: { sessionId },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        }),
      ]);
      return {
        session: toSessionDto(session),
        goals: goals.map(toGoalDto),
        envelopes: envelopes.map(toEnvelopeDto),
        ledger: ledger.map(toLedgerDto),
      };
    });
  }

  /** Stores a Prism-approved mini goal on today's locked envelope so the user can accept it. */
  async offerDownscale(goalId: string, miniGoal: string): Promise<{ envelope: DailyEnvelope; goalTitle: string } | null> {
    const goalSession = await this.prisma.goal.findUnique({ where: { id: goalId }, select: { sessionId: true } });
    if (!goalSession) return null;
    return this.prisma.$transaction(async (tx) => {
      await this.lockSession(tx, goalSession.sessionId);
      const goal = await tx.goal.findUnique({ where: { id: goalId }, include: { session: true } });
      if (!goal || goal.status !== 'ACTIVE') return null;
      await this.syncTodayEnvelopes(tx, goal.session, istDateKey());
      const envelope = await tx.dailyEnvelope.findUnique({
        where: { goalId_dateIst_kind: { goalId, dateIst: istDateKey(), kind: 'DAILY' } },
      });
      if (!envelope || envelope.status !== 'LOCKED' || envelope.downscaleAccepted) return null;
      const updated = await tx.dailyEnvelope.update({
        where: { id: envelope.id },
        data: { miniGoal, miniGoalSource: miniGoal, downscaleAccepted: false },
      });
      return { envelope: updated, goalTitle: goal.title };
    });
  }

  async respondDownscale(
    sessionId: string,
    envelopeId: string,
    accept: boolean,
  ): Promise<{ envelope: ReturnType<typeof toEnvelopeDto>; accepted: boolean; miniGoal: string | null; session: ReturnType<typeof toSessionDto> }> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockSession(tx, sessionId);
      const session = await this.requireSession(tx, sessionId);
      const envelope = await tx.dailyEnvelope.findFirst({
        where: { id: envelopeId, sessionId, kind: 'DAILY' },
      });
      if (!envelope) throw new AppException('ENVELOPE_NOT_FOUND');
      if (envelope.status !== 'LOCKED') {
        throw new AppException('INVALID_STATE', 'Today\'s envelope is already settled.');
      }
      if (accept && !envelope.miniGoal) {
        throw new AppException('INVALID_STATE', 'No mini-goal is on offer for this envelope.');
      }
      if (accept && envelope.amountInr <= 0) {
        throw new AppException('INVALID_STATE', 'This envelope has no funds allocated.');
      }
      const updated = await tx.dailyEnvelope.update({
        where: { id: envelope.id },
        data: {
          downscaleAccepted: accept,
          miniGoal: accept ? envelope.miniGoal : null,
          miniGoalSource: accept ? envelope.miniGoalSource ?? envelope.miniGoal : null,
        },
      });
      return {
        envelope: toEnvelopeDto(updated),
        accepted: accept,
        miniGoal: updated.miniGoal,
        session: toSessionDto(session),
      };
    });
  }

  async getTodayLockedEnvelope(
    goalId: string,
  ): Promise<{ envelope: DailyEnvelope; goalTitle: string; proofRule: string; session: Session } | null> {
    const goalSession = await this.prisma.goal.findUnique({ where: { id: goalId }, select: { sessionId: true } });
    if (!goalSession) throw new AppException('GOAL_NOT_FOUND');
    return this.prisma.$transaction(async (tx) => {
      await this.lockSession(tx, goalSession.sessionId);
      const goal = await tx.goal.findUnique({ where: { id: goalId }, include: { session: true } });
      if (!goal) throw new AppException('GOAL_NOT_FOUND');
      if (goal.status !== 'ACTIVE') throw new AppException('INVALID_STATE', 'This goal is no longer active.');
      await this.syncTodayEnvelopes(tx, goal.session, istDateKey());
      const envelope = await tx.dailyEnvelope.findUnique({
        where: { goalId_dateIst_kind: { goalId, dateIst: istDateKey(), kind: 'DAILY' } },
      });
      if (!envelope || envelope.status !== 'LOCKED' || envelope.amountInr <= 0) return null;
      return {
        envelope,
        goalTitle: goal.title,
        proofRule: goal.proofRule,
        session: goal.session,
      };
    });
  }

  /**
   * Single transactional money path for a verified proof. Advisory lock + conditional envelope
   * claim guarantee one settlement per envelope and consistent session balances.
   */
  async unlockForVerifiedProof(
    tx: Tx,
    sessionId: string,
    envelopeId: string,
  ): Promise<{ session: Session; unlockedInr: number; rolledOverInr: number }> {
    await this.lockSession(tx, sessionId);
    let session = await this.requireSession(tx, sessionId);
    const envelope = await tx.dailyEnvelope.findUnique({ where: { id: envelopeId } });
    if (!envelope) throw new AppException('ENVELOPE_NOT_FOUND');
    if (envelope.status !== 'LOCKED') {
      throw new AppException('INVALID_STATE', 'Today\'s envelope is already settled.');
    }
    if (envelope.amountInr <= 0) {
      throw new AppException('INVALID_STATE', 'Today\'s envelope has no funds allocated.');
    }
    const isDownscale = envelope.downscaleAccepted;
    const claim = await tx.dailyEnvelope.updateMany({
      where: { id: envelope.id, status: 'LOCKED' },
      data: {
        status: isDownscale ? 'PARTIAL_DOWNSCALE' : 'UNLOCKED',
        settledAt: new Date(),
      },
    });
    if (claim.count !== 1) {
      throw new AppException('INVALID_STATE', 'Today\'s envelope is already settled.');
    }
    let unlockedInr = 0;
    let rolledOverInr = 0;
    if (isDownscale) {
      unlockedInr = Math.min(DOWNSCALE_UNLOCK_INR, envelope.amountInr);
      rolledOverInr = Math.max(0, envelope.amountInr - unlockedInr);
      session = (
        await this.appendLedger(tx, session, {
          type: 'DOWNSCALE_UNLOCK',
          amountInr: unlockedInr,
          goalId: envelope.goalId,
          envelopeId: envelope.id,
          note: 'Downscaled mini-goal verified',
        })
      ).session;
      if (rolledOverInr > 0) {
        let buffer = await tx.dailyEnvelope.findFirst({
          where: { sessionId, kind: 'BUFFER', status: 'LOCKED' },
        });
        if (buffer) {
          buffer = await tx.dailyEnvelope.update({
            where: { id: buffer.id },
            data: { amountInr: { increment: rolledOverInr } },
          });
        } else {
          buffer = await tx.dailyEnvelope.create({
            data: {
              sessionId,
              goalId: null,
              dateIst: istDateKey(),
              amountInr: rolledOverInr,
              status: 'LOCKED',
              kind: 'BUFFER',
            },
          });
        }
        session = (
          await this.appendLedger(tx, session, {
            type: 'ROLLOVER',
            amountInr: rolledOverInr,
            goalId: envelope.goalId,
            envelopeId: buffer.id,
            note: 'Rolled over to buffer day',
          })
        ).session;
      }
    } else {
      unlockedInr = envelope.amountInr;
      session = (
        await this.appendLedger(tx, session, {
          type: 'UNLOCK',
          amountInr: unlockedInr,
          goalId: envelope.goalId,
          envelopeId: envelope.id,
          note: 'Daily reward unlocked',
        })
      ).session;
    }
    // Streak counts days, not goals: only the first settled envelope of the business day adds one.
    const otherSettledToday = await tx.dailyEnvelope.count({
      where: {
        sessionId,
        dateIst: istDateKey(),
        id: { not: envelope.id },
        status: { in: ['UNLOCKED', 'PARTIAL_DOWNSCALE'] },
      },
    });
    session = await tx.session.update({
      where: { id: sessionId },
      data: {
        currentStreak: otherSettledToday === 0 ? { increment: 1 } : session.currentStreak,
        consecutiveMisses: 0,
      },
    });
    return { session, unlockedInr, rolledOverInr };
  }

  /**
   * 3:00 AM IST settlement. Materializes missing funded days inside the 10-day plan window,
   * forfeits every LOCKED daily envelope dated before today (no backlog, no rollover),
   * recomputes trailing consecutive misses, and adds a recalibration card on 2+ misses.
   */
  @Cron('0 3 * * *', { timeZone: 'Asia/Kolkata' })
  async settleDueEnvelopes(now: Date = new Date()): Promise<{
    dateIst: string;
    sessionsProcessed: number;
    forfeitedEnvelopes: number;
    recalibrateCards: number;
  }> {
    const today = istDateKey(now);
    const yesterday = addDaysIst(today, -1);
    const dueSessions = await this.prisma.session.findMany({
      where: { envelopes: { some: { kind: 'DAILY', status: 'LOCKED', dateIst: { lt: today } } } },
      select: { id: true },
    });
    const activeSessions = await this.prisma.session.findMany({
      where: { goals: { some: { status: 'ACTIVE' } }, envelopes: { some: { kind: 'DAILY' } } },
      select: { id: true },
    });
    const sessionIds = [...new Set([...dueSessions, ...activeSessions].map((row) => row.id))];
    let forfeitedEnvelopes = 0;
    let recalibrateCards = 0;

    for (const sessionId of sessionIds) {
      try {
        await this.prisma.$transaction(async (tx) => {
          await this.lockSession(tx, sessionId);
          let session = await this.requireSession(tx, sessionId);
          const goals = await tx.goal.findMany({ where: { sessionId }, orderBy: { createdAt: 'asc' } });
          const envelopes = await tx.dailyEnvelope.findMany({ where: { sessionId, kind: 'DAILY' } });
          if (!goals.length || !envelopes.length) return;

          const dates = [...new Set(envelopes.map((envelope) => envelope.dateIst))].sort();
          const planStart = dates[0];
          const planEnd = addDaysIst(planStart, session.durationDays - 1);
          const cutoffDate = yesterday <= planEnd ? yesterday : planEnd;
          const key = (goalId: string | null, date: string) => `${goalId ?? 'buffer'}|${date}`;
          const existing = new Map<string, DailyEnvelope>(envelopes.map((envelope) => [key(envelope.goalId, envelope.dateIst), envelope]));

          const goalFirst = new Map<string, string>();
          for (const goal of goals) {
            const goalDates = envelopes.filter((envelope) => envelope.goalId === goal.id).map((envelope) => envelope.dateIst).sort();
            const createdDate = istDateKey(goal.createdAt);
            goalFirst.set(goal.id, goalDates[0] ?? (createdDate < planStart ? planStart : createdDate));
          }

          if (cutoffDate >= planStart) {
            for (let date = planStart; date <= cutoffDate; date = addDaysIst(date, 1)) {
              const fundedGoals = goals.filter((goal) => (goalFirst.get(goal.id) ?? planStart) <= date);
              if (!fundedGoals.length) continue;
              const dayIndex = Math.max(0, Math.min(session.durationDays - 1, daysBetweenIst(planStart, date)));
              const dayBudget = dailyBudgetForDay(
                session.dailyBudgetInr,
                session.durationDays,
                dayIndex,
                session.planRemainderInr,
              );
              const shares = splitDailyBudget(dayBudget, fundedGoals.length);
              for (let index = 0; index < fundedGoals.length; index += 1) {
                const goal = fundedGoals[index];
                if (existing.has(key(goal.id, date))) continue;
                const amount = shares[index] ?? 0;
                if (amount <= 0) continue;
                const created = await tx.dailyEnvelope.create({
                  data: {
                    sessionId,
                    goalId: goal.id,
                    dateIst: date,
                    amountInr: amount,
                    status: 'LOCKED',
                    kind: 'DAILY',
                  },
                });
                existing.set(key(goal.id, date), created);
              }
            }
          }

          const due = [...existing.values()]
            .filter((envelope) => envelope.status === 'LOCKED' && envelope.dateIst < today)
            .sort((a, b) => a.dateIst.localeCompare(b.dateIst) || a.createdAt.getTime() - b.createdAt.getTime());
          let forfeitedThisRun = 0;
          for (const envelope of due) {
            const claim = await tx.dailyEnvelope.updateMany({
              where: { id: envelope.id, status: 'LOCKED' },
              data: { status: 'FORFEITED', settledAt: now },
            });
            if (claim.count !== 1) continue;
            envelope.status = 'FORFEITED';
            if (envelope.amountInr > 0) {
              session = (
                await this.appendLedger(tx, session, {
                  type: 'FORFEIT',
                  amountInr: envelope.amountInr,
                  goalId: envelope.goalId,
                  envelopeId: envelope.id,
                  note: `Missed ${envelope.dateIst}`,
                })
              ).session;
            }
            forfeitedThisRun += 1;
          }

          await tx.checklistItem.updateMany({
            where: { sessionId, dateIst: { lt: today }, status: { in: ['PENDING', 'VERIFYING', 'HELD'] } },
            data: { status: 'FORFEITED' },
          });

          const forfeitedDates = [...new Set(
            [...existing.values()]
              .filter((envelope) => envelope.dateIst < today && envelope.status === 'FORFEITED')
              .map((envelope) => envelope.dateIst),
          )].sort().reverse();
          let trailingMisses = 0;
          let cursor = yesterday;
          for (const date of forfeitedDates) {
            if (date === cursor) {
              trailingMisses += 1;
              cursor = addDaysIst(cursor, -1);
            } else if (date < cursor) {
              break;
            }
          }
          const consecutiveMisses = trailingMisses > 0 ? trailingMisses : session.consecutiveMisses;
          session = await tx.session.update({
            where: { id: sessionId },
            data: {
              currentStreak: forfeitedThisRun > 0 ? 0 : session.currentStreak,
              consecutiveMisses,
            },
          });
          forfeitedEnvelopes += forfeitedThisRun;

          if (trailingMisses >= 2 && forfeitedThisRun > 0) {
            const suggested =
              session.dailyBudgetInr >= MIN_DAILY_BUDGET_INR
                ? Math.max(MIN_DAILY_BUDGET_INR, Math.round(session.dailyBudgetInr * 0.75))
                : Math.max(1, Math.round(session.dailyBudgetInr * 0.75));
            const payload = {
              title: 'Two misses in a row',
              message: `You missed ${trailingMisses} days in a row. Shrink today's target or recalibrate your plan so it stays doable.`,
              consecutiveMisses: trailingMisses,
              options: [
                { key: 'shrink_goal', label: 'Shrink daily target', description: `Reduce daily budget to ₹${suggested}.` },
                { key: 'update_diagnosis', label: 'Update coaching style', description: 'Change how PakkaKar coaches you daily.' },
                { key: 'keep_going', label: 'Keep going as planned', description: 'Keep the current target and reset the miss counter.' },
              ],
              currentDailyBudgetInr: session.dailyBudgetInr,
              suggestedDailyBudgetInr: suggested,
            };
            let localizedText = payload.message;
            let localizedPayload: unknown = payload;
            if (session.preferredLanguage !== 'en-IN') {
              const localized = await this.localization.localizeContent(
                payload.message,
                payload as unknown as Record<string, unknown>,
                session.preferredLanguage,
              );
              localizedText = localized.text;
              localizedPayload = localized.cardPayload ?? payload;
            }
            await tx.message.create({
              data: {
                sessionId,
                role: 'ASSISTANT',
                language: session.preferredLanguage,
                text: localizedText,
                cardType: 'recalibrate',
                cardPayloadJson: localizedPayload as never,
              },
            });
            recalibrateCards += 1;
          }
        });
      } catch (error) {
        this.logger.error(`Settlement failed for session ${sessionId}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return { dateIst: today, sessionsProcessed: sessionIds.length, forfeitedEnvelopes, recalibrateCards };
  }

  async recalibrate(
    sessionId: string,
    input: { action: 'shrink_goal' | 'update_diagnosis' | 'keep_going'; procrastinationType?: string; newDailyBudgetInr?: number },
  ): Promise<ReturnType<typeof toSessionDto>> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockSession(tx, sessionId);
      let session = await this.requireSession(tx, sessionId);
      if (input.action === 'shrink_goal') {
        const floorBudget = session.dailyBudgetInr >= MIN_DAILY_BUDGET_INR ? MIN_DAILY_BUDGET_INR : 1;
        const suggested =
          session.dailyBudgetInr >= MIN_DAILY_BUDGET_INR
            ? Math.max(MIN_DAILY_BUDGET_INR, Math.round(session.dailyBudgetInr * 0.75))
            : Math.max(1, Math.round(session.dailyBudgetInr * 0.75));
        const requested = input.newDailyBudgetInr ?? suggested;
        const nextBudget = Math.max(floorBudget, Math.min(session.dailyBudgetInr, requested));
        session = await tx.session.update({
          where: { id: sessionId },
          data: { dailyBudgetInr: nextBudget, consecutiveMisses: 0 },
        });
        await this.syncTodayEnvelopes(tx, session, istDateKey());
        session = await this.requireSession(tx, sessionId);
      } else if (input.action === 'update_diagnosis') {
        if (!input.procrastinationType || !PROCRASTINATION_TYPES.includes(input.procrastinationType)) {
          throw new AppException('VALIDATION_FAILED', 'procrastinationType must be blank_page_freeze, overwhelm, distraction_loop, or perfectionism.');
        }
        session = await tx.session.update({
          where: { id: sessionId },
          data: { procrastinationType: input.procrastinationType, consecutiveMisses: 0 },
        });
      } else {
        session = await tx.session.update({
          where: { id: sessionId },
          data: { consecutiveMisses: 0 },
        });
      }
      return toSessionDto(session);
    });
  }
}
