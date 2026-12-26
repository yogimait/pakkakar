import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  DailyEnvelope,
  EnvelopeKind,
  EnvelopeStatus,
  GoalCategory,
  Prisma,
  Session,
} from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import { addDaysIst, istDateKey } from '../common/ist';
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

  constructor(private readonly prisma: PrismaService) {}

  private balancesOf(session: Session): VaultBalances {
    return {
      lockedInr: session.vaultLockedInr,
      unlockedInr: session.vaultUnlockedInr,
      forfeitedInr: session.vaultForfeitedInr,
    };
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
    const next = applyVaultMovement(this.balancesOf(session), input.type, input.amountInr);
    assertVaultInvariant(next, session.depositInr);
    const previousHash = session.ledgerHeadHash ?? GENESIS_HASH;
    const createdAt = input.createdAt ?? new Date();
    const payload: LedgerHashPayload = {
      sessionId: session.id,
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
        sessionId: session.id,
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
      where: { id: session.id },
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
    isDemo?: boolean;
  }): Promise<ReturnType<typeof toSessionDto>> {
    if (input.preferredLanguage && !isSupportedLanguage(input.preferredLanguage)) {
      throw new AppException('VALIDATION_FAILED', 'preferredLanguage is not one of the supported languages.');
    }
    const language = input.preferredLanguage ?? 'hi-IN';
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.session.create({
        data: {
          name: input.name?.trim() || null,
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
   * Creates today's daily envelopes for active goals and rebalances only the still-LOCKED
   * ones so the daily budget is split proportionally (e.g. 2 goals under ₹20 => ₹10 + ₹10).
   */
  async syncTodayEnvelopes(tx: Tx, session: Session, dateIst: string = istDateKey()): Promise<DailyEnvelope[]> {
    const goals = await tx.goal.findMany({
      where: { sessionId: session.id, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });
    if (!goals.length) return [];
    const existing = await tx.dailyEnvelope.findMany({
      where: { sessionId: session.id, dateIst, kind: 'DAILY' },
    });
    const byGoal = new Map<string, DailyEnvelope>();
    for (const envelope of existing) {
      if (envelope.goalId) byGoal.set(envelope.goalId, envelope);
    }
    for (const goal of goals) {
      if (byGoal.has(goal.id)) continue;
      const created = await tx.dailyEnvelope.create({
        data: {
          sessionId: session.id,
          goalId: goal.id,
          dateIst,
          amountInr: 0,
          status: 'LOCKED',
          kind: 'DAILY',
        },
      });
      byGoal.set(goal.id, created);
    }
    const activeGoalIds = new Set(goals.map((goal) => goal.id));
    const activeEnvelopes = [...byGoal.values()].filter((env) => env.goalId && activeGoalIds.has(env.goalId));
    const locked = activeEnvelopes.filter((env) => env.status === 'LOCKED');
    const settledInr = activeEnvelopes
      .filter((env) => env.status !== 'LOCKED')
      .reduce((sum, env) => sum + env.amountInr, 0);
    const remainingBudget = Math.max(0, session.dailyBudgetInr - settledInr);
    const shares = splitDailyBudget(remainingBudget, locked.length);
    for (let index = 0; index < locked.length; index += 1) {
      if (locked[index].amountInr !== shares[index]) {
        await tx.dailyEnvelope.update({
          where: { id: locked[index].id },
          data: { amountInr: shares[index] },
        });
        locked[index].amountInr = shares[index];
      }
    }
    return [...byGoal.values()];
  }

  async ensureTodayEnvelopes(sessionId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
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
    input: { title: string; category?: string; proofRule?: string },
  ): Promise<{ goal: ReturnType<typeof toGoalDto>; envelope: ReturnType<typeof toEnvelopeDto>; session: ReturnType<typeof toSessionDto> }> {
    const title = input.title?.trim();
    if (!title) throw new AppException('VALIDATION_FAILED', 'Goal title is required.');
    const categoryKey = (input.category ?? 'custom').trim().toLowerCase();
    const category = CATEGORY_MAP[categoryKey];
    if (!category) throw new AppException('VALIDATION_FAILED', 'category must be reading, cleaning, fitness, study, or custom.');
    const today = istDateKey();
    return this.prisma.$transaction(async (tx) => {
      const session = await this.requireSession(tx, sessionId);
      const goal = await tx.goal.create({
        data: {
          sessionId,
          title: title.slice(0, 160),
          category,
          proofRule: input.proofRule?.trim()?.slice(0, 400) || 'A fresh photo or short voice note showing the finished work.',
          dailyStakeInr: 0,
        },
      });
      const envelopes = await this.syncTodayEnvelopes(tx, session, today);
      const mine = envelopes.find((env) => env.goalId === goal.id);
      const updatedGoal = mine
        ? await tx.goal.update({ where: { id: goal.id }, data: { dailyStakeInr: mine.amountInr } })
        : goal;
      const refreshed = await this.requireSession(tx, sessionId);
      return {
        goal: toGoalDto(updatedGoal),
        envelope: toEnvelopeDto(mine ?? envelopes[0]),
        session: toSessionDto(refreshed),
      };
    });
  }

  async getVault(sessionId: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await this.requireSession(tx, sessionId);
      await this.syncTodayEnvelopes(tx, existing, istDateKey());
      const session = await this.requireSession(tx, sessionId);
      const [goals, envelopes, ledger] = await Promise.all([
        tx.goal.findMany({ where: { sessionId }, orderBy: { createdAt: 'asc' } }),
        tx.dailyEnvelope.findMany({ where: { sessionId }, orderBy: [{ dateIst: 'asc' }, { createdAt: 'asc' }] }),
        tx.vaultLedgerEntry.findMany({ where: { sessionId }, orderBy: { createdAt: 'asc' } }),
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
    return this.prisma.$transaction(async (tx) => {
      const goal = await tx.goal.findUnique({ where: { id: goalId }, include: { session: true } });
      if (!goal || goal.status !== 'ACTIVE') return null;
      await this.syncTodayEnvelopes(tx, goal.session, istDateKey());
      const envelope = await tx.dailyEnvelope.findUnique({
        where: { goalId_dateIst_kind: { goalId, dateIst: istDateKey(), kind: 'DAILY' } },
      });
      if (!envelope || envelope.status !== 'LOCKED') return null;
      const updated = await tx.dailyEnvelope.update({
        where: { id: envelope.id },
        data: { miniGoal, downscaleAccepted: false },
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
      const updated = await tx.dailyEnvelope.update({
        where: { id: envelope.id },
        data: {
          downscaleAccepted: accept,
          miniGoal: accept ? envelope.miniGoal : null,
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
    return this.prisma.$transaction(async (tx) => {
      const goal = await tx.goal.findUnique({ where: { id: goalId }, include: { session: true } });
      if (!goal) throw new AppException('GOAL_NOT_FOUND');
      if (goal.status !== 'ACTIVE') throw new AppException('INVALID_STATE', 'This goal is no longer active.');
      await this.syncTodayEnvelopes(tx, goal.session, istDateKey());
      const envelope = await tx.dailyEnvelope.findUnique({
        where: { goalId_dateIst_kind: { goalId, dateIst: istDateKey(), kind: 'DAILY' } },
      });
      if (!envelope || envelope.status !== 'LOCKED') return null;
      return {
        envelope,
        goalTitle: goal.title,
        proofRule: goal.proofRule,
        session: goal.session,
      };
    });
  }

  /**
   * Single transactional money path for a verified proof. Handles normal unlock and the
   * accepted Smart Downscale case (₹10 unlocked + remainder rolled over to a buffer day).
   */
  async unlockForVerifiedProof(
    tx: Tx,
    sessionId: string,
    envelopeId: string,
  ): Promise<{ session: Session; unlockedInr: number; rolledOverInr: number }> {
    let session = await this.requireSession(tx, sessionId);
    const envelope = await tx.dailyEnvelope.findUnique({ where: { id: envelopeId } });
    if (!envelope) throw new AppException('ENVELOPE_NOT_FOUND');
    if (envelope.status !== 'LOCKED') {
      throw new AppException('INVALID_STATE', 'Today\'s envelope is already settled.');
    }
    let unlockedInr = 0;
    let rolledOverInr = 0;
    if (envelope.downscaleAccepted) {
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
      await tx.dailyEnvelope.update({
        where: { id: envelope.id },
        data: { status: 'PARTIAL_DOWNSCALE', settledAt: new Date() },
      });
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
      await tx.dailyEnvelope.update({
        where: { id: envelope.id },
        data: { status: 'UNLOCKED', settledAt: new Date() },
      });
    }
    session = await tx.session.update({
      where: { id: sessionId },
      data: { currentStreak: { increment: 1 }, consecutiveMisses: 0 },
    });
    return { session, unlockedInr, rolledOverInr };
  }

  /**
   * 3:00 AM IST settlement: every LOCKED daily envelope from an earlier business day is
   * forfeited in place (no rollover, no backlog). Two consecutive misses add a recalibration card.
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
    const sessions = await this.prisma.session.findMany({
      where: {
        envelopes: { some: { kind: 'DAILY', status: 'LOCKED', dateIst: { lt: today } } },
      },
      select: { id: true },
    });
    let forfeitedEnvelopes = 0;
    let recalibrateCards = 0;
    for (const { id } of sessions) {
      await this.prisma.$transaction(async (tx) => {
        let session = await this.requireSession(tx, id);
        const due = await tx.dailyEnvelope.findMany({
          where: { sessionId: id, kind: 'DAILY', status: 'LOCKED', dateIst: { lt: today } },
          orderBy: { dateIst: 'asc' },
        });
        for (const envelope of due) {
          session = (
            await this.appendLedger(tx, session, {
              type: 'FORFEIT',
              amountInr: envelope.amountInr,
              goalId: envelope.goalId,
              envelopeId: envelope.id,
              note: `Missed ${envelope.dateIst}`,
            })
          ).session;
          await tx.dailyEnvelope.update({
            where: { id: envelope.id },
            data: { status: 'FORFEITED', settledAt: now },
          });
          forfeitedEnvelopes += 1;
        }
        const missedYesterday = due.some((envelope) => envelope.dateIst === yesterday);
        const consecutive = missedYesterday ? session.consecutiveMisses + 1 : session.consecutiveMisses;
        session = await tx.session.update({
          where: { id },
          data: { currentStreak: 0, consecutiveMisses: consecutive },
        });
        if (consecutive >= 2) {
          const suggested = Math.max(MIN_DAILY_BUDGET_INR, Math.round(session.dailyBudgetInr * 0.75));
          const payload = {
            title: 'Two misses in a row',
            message: `You missed ${consecutive} days in a row. Shrink today's target or recalibrate your plan so it stays doable.`,
            consecutiveMisses: consecutive,
            options: [
              { key: 'shrink_goal', label: 'Shrink daily target', description: `Reduce daily budget to ₹${suggested}.` },
              { key: 'update_diagnosis', label: 'Update coaching style', description: 'Change how PakkaKar coaches you daily.' },
              { key: 'keep_going', label: 'Keep going as planned', description: 'Keep the current target and reset the miss counter.' },
            ],
            currentDailyBudgetInr: session.dailyBudgetInr,
            suggestedDailyBudgetInr: suggested,
          };
          await tx.message.create({
            data: {
              sessionId: id,
              role: 'ASSISTANT',
              text: payload.message,
              cardType: 'recalibrate',
              cardPayloadJson: payload,
            },
          });
          recalibrateCards += 1;
        }
      });
    }
    return { dateIst: today, sessionsProcessed: sessions.length, forfeitedEnvelopes, recalibrateCards };
  }

  async recalibrate(
    sessionId: string,
    input: { action: 'shrink_goal' | 'update_diagnosis' | 'keep_going'; procrastinationType?: string; newDailyBudgetInr?: number },
  ): Promise<ReturnType<typeof toSessionDto>> {
    return this.prisma.$transaction(async (tx) => {
      let session = await this.requireSession(tx, sessionId);
      if (input.action === 'shrink_goal') {
        const nextBudget = input.newDailyBudgetInr ?? Math.max(MIN_DAILY_BUDGET_INR, Math.round(session.dailyBudgetInr * 0.75));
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
