import { Injectable, Logger } from '@nestjs/common';
import type { ChecklistItem, ChecklistStatus, Prisma, Session } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import { LocalizationService } from '../common/localization.service';
import { daysBetweenIst, istDateKey, todayCutoffIso } from '../common/ist';
import { detectLanguageFromText, looksLikeLanguage } from '../common/language';
import { PrismaService } from '../common/prisma.service';
import { SarvamService } from '../sarvam/sarvam.service';
import { GoalCategory, GoalDiscovery, GoalPlan, PracticalityResult } from '../sarvam/sarvam.types';
import { baseDailyBudget, MAX_PLAN_DURATION_DAYS, planRemainderInr } from '../vault/ledger.logic';

export interface StoredPlan extends GoalPlan {
  timeframeDays: number;
  dailyMinutes: number;
  summaryLocalized?: string;
  summaryLanguage?: string;
  rejected?: boolean;
  counterProposal?: string;
  counterTitle?: string;
  counterMinutes?: number;
  counterDays?: number;
  rejectedGoalTitle?: string;
}

export interface ChecklistDto {
  items: ReturnType<WorkspaceService['toChecklistDto']>[];
  done: number;
  total: number;
  cutoffAt: string;
}

type Tx = Prisma.TransactionClient;

@Injectable()
export class WorkspaceService {
  private readonly logger = new Logger(WorkspaceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sarvam: SarvamService,
    private readonly localization: LocalizationService,
  ) {}

  toChecklistDto(item: ChecklistItem) {
    return {
      id: item.id,
      sessionId: item.sessionId,
      dayNumber: item.dayNumber,
      dateIst: item.dateIst,
      orderIndex: item.orderIndex,
      title: item.title,
      proofRequirement: item.proofRequirement,
      status: item.status.toLowerCase() as Lowercase<ChecklistStatus>,
    };
  }

  parsePlan(session: Pick<Session, 'planJson'>): StoredPlan | null {
    const raw = session.planJson;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const record = raw as Record<string, unknown>;
    if (record.rejected === true) {
      return {
        summary: '',
        proofRule: '',
        days: [],
        timeframeDays: Number(record.timeframeDays ?? 10),
        dailyMinutes: Number(record.dailyMinutes ?? 30),
        rejected: true,
        counterProposal: typeof record.counterProposal === 'string' ? record.counterProposal : undefined,
        counterTitle: typeof record.counterTitle === 'string' ? record.counterTitle : undefined,
        counterMinutes: typeof record.counterMinutes === 'number' ? record.counterMinutes : undefined,
        counterDays: typeof record.counterDays === 'number' ? record.counterDays : undefined,
        rejectedGoalTitle: typeof record.rejectedGoalTitle === 'string' ? record.rejectedGoalTitle : undefined,
      };
    }
    if (!Array.isArray(record.days)) return null;
    return {
      summary: typeof record.summary === 'string' ? record.summary : '',
      proofRule: typeof record.proofRule === 'string' ? record.proofRule : '',
      days: record.days as GoalPlan['days'],
      timeframeDays: Number(record.timeframeDays ?? 10),
      dailyMinutes: Number(record.dailyMinutes ?? 30),
      summaryLocalized: typeof record.summaryLocalized === 'string' ? record.summaryLocalized : undefined,
      summaryLanguage: typeof record.summaryLanguage === 'string' ? record.summaryLanguage : undefined,
    };
  }

  planSummary(session: Pick<Session, 'planJson' | 'preferredLanguage'>): string | null {
    const plan = this.parsePlan(session);
    if (!plan || plan.rejected || !plan.summary) return null;
    if (plan.summaryLanguage === session.preferredLanguage && plan.summaryLocalized) return plan.summaryLocalized;
    return plan.summary;
  }

  previousRejection(
    session: Pick<Session, 'planJson'>,
  ): {
    goalTitle: string;
    counterProposal: string;
    counterTitle?: string;
    counterMinutes?: number;
    counterDays?: number;
  } | null {
    const plan = this.parsePlan(session);
    if (!plan?.rejected) return null;
    return {
      goalTitle: plan.rejectedGoalTitle ?? 'previous goal',
      counterProposal: plan.counterProposal ?? 'Try a smaller daily goal for 10 days.',
      counterTitle: plan.counterTitle,
      counterMinutes: plan.counterMinutes,
      counterDays: plan.counterDays,
    };
  }

  async practicalityCheck(goalTitle: string, discovery: GoalDiscovery, turns: string[]): Promise<PracticalityResult> {
    return this.sarvam.practicalityCheck(goalTitle, discovery, turns.join(' '));
  }

  async generatePlan(goalTitle: string, category: GoalCategory, proofRule: string, timeframeDays = 10): Promise<GoalPlan> {
    const days = Math.max(1, Math.min(MAX_PLAN_DURATION_DAYS, Math.round(timeframeDays)));
    return this.sarvam.generatePlan(goalTitle, category, proofRule, days);
  }

  async saveRejectedPracticality(
    sessionId: string,
    goalTitle: string,
    discovery: GoalDiscovery,
    result: PracticalityResult,
  ): Promise<void> {
    const rejected: StoredPlan = {
      summary: '',
      proofRule: '',
      days: [],
      timeframeDays: discovery.timeframeDays,
      dailyMinutes: discovery.dailyMinutes,
      rejected: true,
      counterProposal: result.counterProposal ?? undefined,
      counterTitle: result.counterTitle ?? undefined,
      counterMinutes: result.counterMinutes ?? undefined,
      counterDays: result.counterDays ?? undefined,
      rejectedGoalTitle: goalTitle,
    };
    await this.prisma.session.update({
      where: { id: sessionId },
      data: {
        practicalityScore: result.score,
        planJson: rejected as unknown as Prisma.InputJsonValue,
        onboardingComplete: false,
      },
    });
  }

  async saveAcceptedPlan(
    sessionId: string,
    plan: GoalPlan,
    discovery: GoalDiscovery,
    score: number,
    localizedSummary?: { language: string; text: string },
  ): Promise<void> {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: { depositInr: true },
    });
    if (!session) throw new AppException('SESSION_NOT_FOUND');
    const durationDays = Math.max(1, Math.min(MAX_PLAN_DURATION_DAYS, Math.round(discovery.timeframeDays)));
    const baseBudget = baseDailyBudget(session.depositInr, durationDays);
    const stored: StoredPlan = {
      ...plan,
      timeframeDays: durationDays,
      dailyMinutes: discovery.dailyMinutes,
      summaryLocalized: localizedSummary?.text,
      summaryLanguage: localizedSummary?.language,
    };
    await this.prisma.session.update({
      where: { id: sessionId },
      data: {
        practicalityScore: score,
        planJson: stored as unknown as Prisma.InputJsonValue,
        durationDays,
        dailyBudgetInr: baseBudget,
        planRemainderInr: planRemainderInr(session.depositInr, durationDays, baseBudget),
      },
    });
  }

  private formatChecklist(items: ChecklistItem[]): ChecklistDto {
    return {
      items: items.map((item) => this.toChecklistDto(item)),
      done: items.filter((item) => item.status === 'VERIFIED').length,
      total: items.length,
      cutoffAt: todayCutoffIso(),
    };
  }

  /** Materializes today's checklist items from the stored English plan, translated to session language. */
  async ensureTodayChecklist(sessionId: string): Promise<ChecklistDto> {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppException('SESSION_NOT_FOUND');
    const dateIst = istDateKey();
    const existing = await this.prisma.checklistItem.findMany({
      where: { sessionId, dateIst },
      orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
    });
    if (existing.length) return this.formatChecklist(existing);
    const plan = this.parsePlan(session);
    if (!plan || plan.rejected || !plan.days.length) return this.formatChecklist([]);

    const firstEnv = await this.prisma.dailyEnvelope.findFirst({
      where: { sessionId, kind: 'DAILY' },
      orderBy: { dateIst: 'asc' },
      select: { dateIst: true },
    });
    const planStart = firstEnv?.dateIst ?? dateIst;
    const dayNumber = daysBetweenIst(planStart, dateIst) + 1;
    if (dayNumber < 1 || dayNumber > plan.days.length) return this.formatChecklist([]);
    const day = plan.days[dayNumber - 1];
    if (!day || !Array.isArray(day.items) || !day.items.length) return this.formatChecklist([]);

    const language = session.preferredLanguage;
    const sourceStrings: string[] = [];
    for (const item of day.items) {
      sourceStrings.push(item.title);
      if (item.proofRequirement) sourceStrings.push(item.proofRequirement);
    }
    let translations = new Map<string, string>();
    try {
      translations = await this.localization.localizeStrings(sourceStrings, language);
    } catch (error) {
      this.logger.warn(`Checklist translation failed: ${String(error)}`);
    }
    const rows = day.items.map((item, index) => ({
      sessionId,
      dayNumber,
      dateIst,
      orderIndex: index,
      title: language === 'en-IN' ? item.title : translations.get(item.title) ?? item.title,
      sourceTitle: item.title,
      proofRequirement:
        language === 'en-IN'
          ? item.proofRequirement
          : item.proofRequirement
            ? translations.get(item.proofRequirement) ?? item.proofRequirement
            : '',
      sourceProofRequirement: item.proofRequirement,
      status: 'PENDING' as const,
    }));

    await this.prisma.$transaction(async (tx) => {
      await this.lockSession(tx, sessionId);
      const again = await tx.checklistItem.count({ where: { sessionId, dateIst } });
      if (again === 0) await tx.checklistItem.createMany({ data: rows });
    });
    const fresh = await this.prisma.checklistItem.findMany({
      where: { sessionId, dateIst },
      orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
    });
    return this.formatChecklist(fresh);
  }

  private async lockSession(tx: Tx, sessionId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${sessionId}))`;
  }

  async markTodayChecklist(
    sessionId: string,
    status: 'VERIFYING' | 'HELD' | 'VERIFIED',
  ): Promise<void> {
    const dateIst = istDateKey();
    const statusFilter =
      status === 'VERIFYING'
        ? (['PENDING', 'HELD'] as ChecklistStatus[])
        : status === 'HELD'
          ? (['PENDING', 'VERIFYING', 'HELD'] as ChecklistStatus[])
          : (['PENDING', 'VERIFYING', 'HELD', 'VERIFIED'] as ChecklistStatus[]);
    await this.prisma.checklistItem.updateMany({
      where: { sessionId, dateIst, status: { in: statusFilter } },
      data: { status },
    });
  }

  async forfeitOverdueChecklist(sessionId: string, todayIst: string): Promise<void> {
    await this.prisma.checklistItem.updateMany({
      where: { sessionId, dateIst: { lt: todayIst }, status: { in: ['PENDING', 'VERIFYING', 'HELD'] } },
      data: { status: 'FORFEITED' },
    });
  }

  /** Translates stored canonical source titles into the new language (never translates translated text). */
  async syncLanguage(sessionId: string, targetLanguage: string): Promise<void> {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) return;
    const currentPlan = this.parsePlan(session);
    if (currentPlan && !currentPlan.rejected && currentPlan.summary) {
      let localized = currentPlan.summary;
      if (targetLanguage !== 'en-IN') {
        try {
          localized = await this.localization.localizeText(currentPlan.summary, targetLanguage);
        } catch (error) {
          this.logger.warn(`Plan summary sync failed: ${String(error)}`);
        }
      }
      if (localized !== currentPlan.summaryLocalized || currentPlan.summaryLanguage !== targetLanguage) {
        const updatedPlan: StoredPlan = {
          ...currentPlan,
          summaryLocalized: localized,
          summaryLanguage: targetLanguage,
        };
        await this.prisma.session.update({
          where: { id: sessionId },
          data: { planJson: updatedPlan as unknown as Prisma.InputJsonValue },
        });
      }
    }
    const goals = await this.prisma.goal.findMany({ where: { sessionId } });
    for (const goal of goals) {
      const sourceTitle = goal.sourceTitle ?? goal.title;
      const sourceLanguage = goal.sourceLanguage ?? detectLanguageFromText(sourceTitle);
      let nextTitle = goal.title;
      if (sourceLanguage === targetLanguage) {
        nextTitle = sourceTitle;
      } else if (!looksLikeLanguage(sourceTitle, targetLanguage)) {
        try {
          const [translated] = await this.sarvam.translate([sourceTitle], targetLanguage, 'auto');
          if (translated?.trim()) nextTitle = translated.trim().slice(0, 160);
        } catch (error) {
          this.logger.warn(`Goal title sync failed: ${String(error)}`);
        }
      } else {
        nextTitle = sourceTitle;
      }
      if (nextTitle !== goal.title || goal.sourceTitle !== sourceTitle || goal.sourceLanguage !== sourceLanguage) {
        await this.prisma.goal.update({
          where: { id: goal.id },
          data: { title: nextTitle, sourceTitle, sourceLanguage },
        });
      }
    }

    const cards = await this.prisma.progressCard.findMany({ where: { sessionId } });
    for (const card of cards) {
      const sourceTitle = card.sourceTitle ?? card.title;
      const sourceLanguage = card.sourceLanguage ?? card.language ?? detectLanguageFromText(sourceTitle);
      let nextTitle = card.title;
      if (sourceLanguage === targetLanguage) nextTitle = sourceTitle;
      else if (!looksLikeLanguage(sourceTitle, targetLanguage)) {
        try {
          const [translated] = await this.sarvam.translate([sourceTitle], targetLanguage, 'auto');
          if (translated?.trim()) nextTitle = translated.trim();
        } catch (error) {
          this.logger.warn(`Progress title sync failed: ${String(error)}`);
        }
      } else nextTitle = sourceTitle;
      if (nextTitle !== card.title || card.sourceTitle !== sourceTitle || card.sourceLanguage !== sourceLanguage) {
        await this.prisma.progressCard.update({
          where: { id: card.id },
          data: { title: nextTitle, sourceTitle, sourceLanguage },
        });
      }
    }

    const items = await this.prisma.checklistItem.findMany({ where: { sessionId } });
    if (items.length) {
      const sources = new Set<string>();
      for (const item of items) {
        if (item.sourceTitle) sources.add(item.sourceTitle);
        if (item.sourceProofRequirement) sources.add(item.sourceProofRequirement);
      }
      let translations = new Map<string, string>();
      try {
        translations = await this.localization.localizeStrings([...sources], targetLanguage);
      } catch (error) {
        this.logger.warn(`Checklist language sync failed: ${String(error)}`);
      }
      for (const item of items) {
        const sourceTitle = item.sourceTitle ?? item.title;
        const sourceProof = item.sourceProofRequirement ?? item.proofRequirement;
        const nextTitle = item.sourceTitle ? (targetLanguage === 'en-IN' ? sourceTitle : translations.get(sourceTitle) ?? item.title) : item.title;
        const nextProof = item.sourceProofRequirement
          ? targetLanguage === 'en-IN'
            ? sourceProof
            : translations.get(sourceProof) ?? item.proofRequirement
          : item.proofRequirement;
        if (nextTitle !== item.title || nextProof !== item.proofRequirement) {
          await this.prisma.checklistItem.update({
            where: { id: item.id },
            data: { title: nextTitle, proofRequirement: nextProof },
          });
        }
      }
    }

    const envelopes = await this.prisma.dailyEnvelope.findMany({
      where: { sessionId, miniGoal: { not: null } },
    });
    for (const envelope of envelopes) {
      const source = envelope.miniGoalSource ?? envelope.miniGoal;
      if (!source) continue;
      const sourceLanguage = detectLanguageFromText(source);
      let next = envelope.miniGoal ?? source;
      if (sourceLanguage === targetLanguage || looksLikeLanguage(source, targetLanguage)) next = source;
      else {
        try {
          const [translated] = await this.sarvam.translate([source], targetLanguage, 'auto');
          if (translated?.trim()) next = translated.trim();
        } catch (error) {
          this.logger.warn(`Mini-goal sync failed: ${String(error)}`);
        }
      }
      if (next !== envelope.miniGoal || envelope.miniGoalSource !== source) {
        await this.prisma.dailyEnvelope.update({
          where: { id: envelope.id },
          data: { miniGoal: next, miniGoalSource: source },
        });
      }
    }
  }

  private async buildWorkspaceList(ownerId: string) {
    const today = istDateKey();
    const cutoffAt = todayCutoffIso();
    const sessions = await this.prisma.session.findMany({
      where: { ownerId },
      orderBy: { updatedAt: 'desc' },
    });
    const ids = sessions.map((session) => session.id);
    const [goals, envelopes, checklist] = ids.length
      ? await Promise.all([
          this.prisma.goal.findMany({
            where: { sessionId: { in: ids } },
            orderBy: { createdAt: 'asc' },
          }),
          this.prisma.dailyEnvelope.findMany({
            where: { sessionId: { in: ids }, dateIst: today, kind: 'DAILY' },
            orderBy: { createdAt: 'asc' },
          }),
          this.prisma.checklistItem.findMany({
            where: { sessionId: { in: ids }, dateIst: today },
            select: { sessionId: true, status: true },
          }),
        ])
      : [[], [], []];
    const firstGoal = new Map<string, (typeof goals)[number]>();
    for (const goal of goals) if (!firstGoal.has(goal.sessionId)) firstGoal.set(goal.sessionId, goal);
    const envelopeBySession = new Map<string, (typeof envelopes)[number]>();
    for (const envelope of envelopes) {
      const current = envelopeBySession.get(envelope.sessionId);
      if (!current || (current.status !== 'LOCKED' && envelope.status === 'LOCKED')) {
        envelopeBySession.set(envelope.sessionId, envelope);
      }
    }
    const checklistBySession = new Map<string, { done: number; total: number }>();
    for (const row of checklist) {
      const entry = checklistBySession.get(row.sessionId) ?? { done: 0, total: 0 };
      entry.total += 1;
      if (row.status === 'VERIFIED') entry.done += 1;
      checklistBySession.set(row.sessionId, entry);
    }
    const wallet = sessions.reduce(
      (sum, session) => ({
        allocatedInr: sum.allocatedInr + session.depositInr,
        lockedInr: sum.lockedInr + session.vaultLockedInr,
        unlockedInr: sum.unlockedInr + session.vaultUnlockedInr,
        forfeitedInr: sum.forfeitedInr + session.vaultForfeitedInr,
      }),
      { allocatedInr: 0, lockedInr: 0, unlockedInr: 0, forfeitedInr: 0 },
    );
    const workspaces = sessions.map((session) => {
      const goal = firstGoal.get(session.id) ?? null;
      const envelope = envelopeBySession.get(session.id) ?? null;
      const counts = checklistBySession.get(session.id) ?? { done: 0, total: 0 };
      const status = session.onboardingComplete
        ? goal?.status === 'ACTIVE'
          ? 'active'
          : (goal?.status.toLowerCase() ?? 'active')
        : 'onboarding';
      return {
        id: session.id,
        title: goal?.title ?? session.name ?? 'New goal',
        category: goal?.category.toLowerCase() ?? null,
        status,
        preferredLanguage: session.preferredLanguage,
        allocatedInr: session.depositInr,
        dailyStakeInr: session.dailyBudgetInr,
        vaultLockedInr: session.vaultLockedInr,
        vaultUnlockedInr: session.vaultUnlockedInr,
        vaultForfeitedInr: session.vaultForfeitedInr,
        currentStreak: session.currentStreak,
        onboardingComplete: session.onboardingComplete,
        practicalityScore: session.practicalityScore,
        planSummary: this.planSummary(session),
        todayChecklistDone: counts.done,
        todayChecklistTotal: counts.total,
        todayEnvelopeAmountInr: envelope?.amountInr ?? null,
        todayEnvelopeStatus: envelope?.status.toLowerCase() ?? null,
        nextCutoffAt: cutoffAt,
        updatedAt: session.updatedAt.toISOString(),
      };
    });
    return { ownerId, wallet, workspaces };
  }

  async listWorkspaces(ownerId: string) {
    const normalized = ownerId?.trim();
    if (!normalized || normalized.length > 100) {
      throw new AppException('VALIDATION_FAILED', 'ownerId query parameter is required.');
    }
    return this.buildWorkspaceList(normalized);
  }

  async claimWorkspace(sessionId: string, ownerId: string) {
    const normalized = ownerId?.trim();
    if (!normalized || normalized.length > 100) {
      throw new AppException('VALIDATION_FAILED', 'ownerId is required.');
    }
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppException('SESSION_NOT_FOUND');
    if (!session.ownerId) {
      await this.prisma.session.update({ where: { id: sessionId }, data: { ownerId: normalized } });
    } else if (session.ownerId !== normalized) {
      throw new AppException('INVALID_STATE', 'This workspace belongs to another account.');
    }
    return this.buildWorkspaceList(normalized);
  }
}
