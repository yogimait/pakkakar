import { Injectable, Logger } from '@nestjs/common';
import type { MessageRole } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import { LocalizationService } from '../common/localization.service';
import {
  toChatMessageDto,
  toGoalDto,
  toProgressCardDto,
  toSessionDto,
} from '../common/mappers';
import { PrismaService } from '../common/prisma.service';
import { SarvamService } from '../sarvam/sarvam.service';
import { isSupportedLanguage, GoalDiscovery } from '../sarvam/sarvam.types';
import { VaultService } from '../vault/vault.service';
import { WorkspaceService } from '../workspace/workspace.service';
import { istDateKey } from '../common/ist';
import { parseExplicitDiscovery } from '../common/discovery';
import { detectSafetyIntervention, type SafetyIntervention } from './safety';

const ONBOARDING_TURNS_REQUIRED = 3;

function looseText(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/["'“”‘’]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferGoalCategory(text: string): 'reading' | 'cleaning' | 'fitness' | 'study' | 'custom' {
  const lower = text.toLowerCase();
  if (/(read|book|page|chapter|novel)/.test(lower)) return 'reading';
  if (/(clean|tidy|room|desk|laundry|dish|organi[sz]e)/.test(lower)) return 'cleaning';
  if (/(gym|workout|run|walk|exercise|fitness|yoga|bike|cycle|swim|sport|ride|weight|diet|lose fat|muscle)/.test(lower)) return 'fitness';
  if (/(study|exam|revise|revision|homework|assignment|notes|code|project|learn|course|class|physics|maths?|science|chemistry|biology|geometry|algebra|problem)/.test(lower)) return 'study';
  return 'custom';
}

function discoveryFromText(text: string, fallback: GoalDiscovery): GoalDiscovery {
  const parsed = parseExplicitDiscovery(text);
  return {
    timeframeDays: parsed.timeframeDays ?? fallback.timeframeDays,
    dailyMinutes: parsed.dailyMinutes ?? fallback.dailyMinutes,
  };
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: VaultService,
    private readonly sarvam: SarvamService,
    private readonly localization: LocalizationService,
    private readonly workspaces: WorkspaceService,
  ) {}

  private async requireSession(sessionId: string) {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppException('SESSION_NOT_FOUND');
    return session;
  }

  async addMessage(
    sessionId: string,
    role: MessageRole,
    data: {
      text: string;
      language?: string;
      audioUrl?: string | null;
      cardType?: string | null;
      cardPayload?: Record<string, unknown> | null;
      suggestions?: string[];
    },
  ) {
    const message = await this.prisma.message.create({
      data: {
        sessionId,
        role,
        language: data.language ?? 'en-IN',
        text: data.text,
        audioUrl: data.audioUrl ?? null,
        cardType: data.cardType ?? null,
        cardPayloadJson: data.cardPayload ? (data.cardPayload as never) : undefined,
        suggestionsJson: data.suggestions?.length ? (data.suggestions as never) : undefined,
      },
    });
    return toChatMessageDto(message);
  }

  /**
   * Assistant text and cards are always stored in the session's selected language.
   * LLM-generated content is already localized (`localized: true`); deterministic strings
   * are translated through Mayura before saving so the client never shows English first.
   */
  async addAssistantMessage(
    sessionId: string,
    data: {
      text: string;
      audioUrl?: string | null;
      cardType?: string | null;
      cardPayload?: Record<string, unknown> | null;
      suggestions?: string[];
    },
    options?: { language?: string; localized?: boolean; skipKeys?: string[] },
  ) {
    const language = options?.language ?? (await this.requireSession(sessionId)).preferredLanguage;
    let text = data.text;
    let cardPayload = data.cardPayload ?? null;
    if (!options?.localized) {
      const localized = await this.localization.localizeContent(text, cardPayload, language, options?.skipKeys);
      text = localized.text;
      cardPayload = localized.cardPayload;
    }
    return this.addMessage(sessionId, 'ASSISTANT', {
      text,
      language,
      audioUrl: data.audioUrl ?? null,
      cardType: data.cardType ?? null,
      cardPayload,
      suggestions: data.suggestions,
    });
  }

  async getState(sessionId: string) {
    await this.requireSession(sessionId);
    const [session, goals, messages] = await Promise.all([
      this.requireSession(sessionId),
      this.prisma.goal.findMany({ where: { sessionId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.message.findMany({ where: { sessionId }, orderBy: { createdAt: 'asc' } }),
    ]);
    let checklist: Awaited<ReturnType<WorkspaceService['ensureTodayChecklist']>> = {
      items: [],
      done: 0,
      total: 0,
      cutoffAt: toSessionDto(session).cutoffAt,
    };
    try {
      checklist = await this.workspaces.ensureTodayChecklist(sessionId);
    } catch (error) {
      this.logger.warn(`Checklist load failed: ${String(error)}`);
    }
    return {
      session: toSessionDto(session),
      goals: goals.map(toGoalDto),
      messages: messages.map(toChatMessageDto),
      checklist: checklist.items,
      cutoffAt: checklist.cutoffAt,
    };
  }

  async updateLanguage(sessionId: string, preferredLanguage: string) {
    if (!isSupportedLanguage(preferredLanguage)) {
      throw new AppException('VALIDATION_FAILED', 'preferredLanguage is not one of the supported languages.');
    }
    const session = await this.requireSession(sessionId);
    await this.workspaces.syncLanguage(sessionId, preferredLanguage);
    const updated = await this.prisma.session.update({
      where: { id: sessionId },
      data: { preferredLanguage },
    });
    return toSessionDto(updated);
  }

  /** Safety refusals never advance onboarding, create goals, or move money; translate defensively. */
  private async addSafetyReply(sessionId: string, language: string, intervention: SafetyIntervention) {
    let text = intervention.reply;
    if (language !== 'en-IN') {
      try {
        text = await this.localization.localizeText(intervention.reply, language);
      } catch (error) {
        this.logger.warn(`Safety reply localization failed: ${String(error)}`);
        text = intervention.reply;
      }
    }
    return this.addAssistantMessage(sessionId, { text, suggestions: [] }, { language, localized: true });
  }

  /** Canonical plans are stored in English so later language switches never leak source-script titles. */
  private async canonicalPlanGoalTitle(goalTitle: string, language: string): Promise<string> {
    const title = goalTitle.trim();
    if (!title || !/[\u0900-\u0D7F]/.test(title)) return title;
    try {
      const [translated] = await this.sarvam.translate([title], 'en-IN', language);
      if (translated?.trim() && !/[\u0900-\u0D7F]/.test(translated)) return translated.trim().slice(0, 120);
    } catch (error) {
      this.logger.warn(`Canonical English goal title translation failed: ${String(error)}`);
    }
    return 'this goal';
  }

  async progress(sessionId: string, query?: string) {
    await this.requireSession(sessionId);
    const q = query?.trim();
    const cards = await this.prisma.progressCard.findMany({
      where: {
        sessionId,
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' as const } },
                { extractedText: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
    return { cards: cards.map(toProgressCardDto) };
  }

  async chat(sessionId: string, rawText: string) {
    const text = (rawText ?? '').trim();
    if (!text) throw new AppException('VALIDATION_FAILED', 'Message text is required.');
    let session = await this.requireSession(sessionId);
    const language = session.preferredLanguage;
    const userMessage = await this.addMessage(sessionId, 'USER', { text, language });
    const replies: ReturnType<typeof toChatMessageDto>[] = [];

    const safety = detectSafetyIntervention(text);
    if (safety) {
      replies.push(await this.addSafetyReply(sessionId, language, safety));
      return { userMessage, replies, session: toSessionDto(session) };
    }

    const activeGoals = await this.prisma.goal.findMany({
      where: { sessionId, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });

    // Onboarding: every turn is analyzed by the LLM. Gibberish/off-topic does not advance.
    if (!session.procrastinationType && activeGoals.length === 0) {
      const previousUserMessages = await this.prisma.message.findMany({
        where: {
          sessionId,
          role: 'USER',
          id: { not: userMessage.id },
          createdAt: { lt: userMessage.createdAt },
        },
        orderBy: { createdAt: 'asc' },
        select: { id: true, text: true },
      });
      const priorTexts = previousUserMessages.map((message) => message.text);
      const rawTurns = [...priorTexts, text];
      const turns = rawTurns.filter((turn, index) => index === 0 || looseText(turn) !== looseText(rawTurns[index - 1]));
      const turnNumber = session.onboardingTurns + 1;
      const previousRejection = this.workspaces.previousRejection(session);
      const normalizedText = looseText(text);
      const normalizedCounter = previousRejection ? looseText(previousRejection.counterProposal) : '';
      const acceptsCounter = Boolean(
        previousRejection &&
          normalizedCounter &&
          (normalizedText.includes(normalizedCounter) ||
            (normalizedText.length >= 12 && normalizedCounter.includes(normalizedText)) ||
            /smaller target|chhota target|छोटा लक्ष्य/i.test(text) ||
            (text.length <= 90 && /^(ok|okay|yes|haan|ha|chalo|theek hai|thik hai|try|try this|smaller|chhota|accept|haan karunga)\b/i.test(text))),
      );
      // Repeating the same message must not advance onboarding turns or trigger paid provider calls.
      const duplicateTurn =
        !(acceptsCounter && previousRejection) &&
        normalizedText.length > 0 &&
        priorTexts.some((prior) => looseText(prior) === normalizedText);
      if (duplicateTurn) {
        const nudge =
          session.onboardingTurns === 0
            ? 'Tell me one daily goal you want to finish, and by when.'
            : session.onboardingTurns === 1
              ? 'Got it. How many minutes can you give daily, and what usually stops you when you sit down to start?'
              : 'Tell me one new detail about your goal, daily minutes, or what stops you from starting so I can build your plan.';
        replies.push(
          await this.addAssistantMessage(sessionId, { text: nudge, suggestions: [] }, { language, localized: false }),
        );
        return { userMessage, replies, session: toSessionDto(session) };
      }
      const analysis = await this.sarvam.analyzeOnboarding(turns, language, turnNumber, previousRejection);
      if (!analysis.meaningful) {
        replies.push(
          await this.addAssistantMessage(
            sessionId,
            { text: analysis.reply, suggestions: analysis.suggestions },
            { language, localized: true },
          ),
        );
        session = await this.requireSession(sessionId);
        return { userMessage, replies, session: toSessionDto(session) };
      }
      if (turnNumber < ONBOARDING_TURNS_REQUIRED && !(acceptsCounter && previousRejection)) {
        const claimed = await this.prisma.session.updateMany({
          where: { id: sessionId, onboardingTurns: session.onboardingTurns, procrastinationType: null },
          data: { onboardingTurns: turnNumber },
        });
        if (claimed.count !== 1) {
          throw new AppException('INVALID_STATE', 'Another onboarding message is being processed. Try again.');
        }
        replies.push(
          await this.addAssistantMessage(
            sessionId,
            { text: analysis.reply, suggestions: analysis.suggestions },
            { language, localized: true },
          ),
        );
        session = await this.requireSession(sessionId);
        return { userMessage, replies, session: toSessionDto(session) };
      }
      // Never assume missing timeline/minutes: ask only for what the user has not stated yet.
      const missingFields = !(acceptsCounter && previousRejection)
        ? analysis.missing?.length
          ? analysis.missing
          : analysis.discovery
            ? []
            : (['timeframeDays', 'dailyMinutes'] as const)
        : [];
      if (missingFields.length > 0) {
        const askTimeframe = missingFields.includes('timeframeDays');
        const askMinutes = missingFields.includes('dailyMinutes');
        const ask =
          askTimeframe && askMinutes
            ? 'How many days, weeks, or months do you want for this goal, and how many minutes can you give daily?'
            : askTimeframe
              ? 'By when do you want to finish this goal? Tell me the number of days, weeks, or months (up to 90 days).'
              : 'How many minutes can you give daily for this goal?';
        replies.push(
          await this.addAssistantMessage(sessionId, { text: ask, suggestions: [] }, { language, localized: false }),
        );
        return { userMessage, replies, session: toSessionDto(session) };
      }
      if (!analysis.goal || !analysis.diagnosis) {
        throw new AppException('SARVAM_UNAVAILABLE', 'The AI could not complete onboarding. Please send your message again.');
      }
      let goalTitle = analysis.goal.title;
      let goalCategory = analysis.goal.category;
      let goalProofRule = analysis.goal.proofRule;
      let discovery: GoalDiscovery;
      let practicality: {
        score: number;
        verdict: 'accepted' | 'rejected';
        reason: string;
        counterProposal: string | null;
        counterTitle?: string | null;
        counterMinutes?: number | null;
        counterDays?: number | null;
      };
      if (acceptsCounter && previousRejection) {
        goalTitle = previousRejection.counterTitle ?? previousRejection.goalTitle;
        goalCategory = inferGoalCategory(goalTitle);
        discovery = {
          timeframeDays: previousRejection.counterDays ?? 10,
          dailyMinutes:
            previousRejection.counterMinutes ??
            discoveryFromText(previousRejection.counterProposal, { timeframeDays: 10, dailyMinutes: 20 }).dailyMinutes,
        };
        practicality = {
          score: Math.min(60, discovery.dailyMinutes <= 120 && discovery.timeframeDays >= 3 ? 55 : 40),
          verdict: discovery.dailyMinutes <= 120 && discovery.timeframeDays >= 3 ? 'accepted' : 'rejected',
          reason: `Counter-proposal accepted: ${discovery.timeframeDays}-day plan at ${discovery.dailyMinutes} focused minutes per day.`,
          counterProposal: null,
        };
      } else {
        if (!analysis.discovery) {
          const ask = 'How many days, weeks, or months do you want for this goal, and how many minutes can you give daily?';
          replies.push(
            await this.addAssistantMessage(sessionId, { text: ask, suggestions: [] }, { language, localized: false }),
          );
          return { userMessage, replies, session: toSessionDto(session) };
        }
        discovery = analysis.discovery;
        practicality = await this.workspaces.practicalityCheck(
          goalTitle,
          discovery,
          previousRejection ? turns.slice(-1) : turns,
        );
      }
      const allocatedInr = session.depositInr;
      if (practicality.verdict === 'rejected') {
        let localizedCounter = practicality.counterProposal;
        if (localizedCounter && language !== 'en-IN') {
          try {
            localizedCounter = await this.localization.localizeText(localizedCounter, language);
          } catch (error) {
            this.logger.warn(`Counter-proposal localization failed: ${String(error)}`);
          }
        }
        await this.workspaces.saveRejectedPracticality(sessionId, goalTitle, discovery, {
          ...practicality,
          counterProposal: localizedCounter ?? practicality.counterProposal,
        });
        const rejectedCard = {
          verdict: 'rejected',
          score: practicality.score,
          title: 'Practicality check',
          reason: practicality.reason,
          summary: null,
          timeframeDays: discovery.timeframeDays,
          dailyMinutes: discovery.dailyMinutes,
          allocatedInr,
          totalDays: discovery.timeframeDays,
          todayItems: [],
          counterProposal: practicality.counterProposal ?? 'Try a smaller daily goal.',
        };
        replies.push(
          await this.addAssistantMessage(
            sessionId,
            {
              text: `Practicality score ${practicality.score}%. ${practicality.reason} ${practicality.counterProposal ?? ''} Send a revised goal to continue.`,
              cardType: 'practicality',
              cardPayload: rejectedCard,
              suggestions: analysis.suggestions,
            },
            { language, localized: false, skipKeys: ['verdict'] },
          ),
        );
        session = await this.requireSession(sessionId);
        return { userMessage, replies, session: toSessionDto(session) };
      }

      const planGoalTitle = await this.canonicalPlanGoalTitle(goalTitle, language);
      const plan = await this.workspaces.generatePlan(planGoalTitle, goalCategory, goalProofRule, discovery.timeframeDays);
      let localizedSummary = plan.summary;
      if (language !== 'en-IN') {
        try {
          localizedSummary = await this.localization.localizeText(plan.summary, language);
        } catch (error) {
          this.logger.warn(`Plan summary localization failed: ${String(error)}`);
        }
      }
      // Claim onboarding completion atomically BEFORE any plan/goal writes; concurrent turn-3
      // requests must never create duplicate goals or double-lock stake.
      const completed = await this.prisma.session.updateMany({
        where: { id: sessionId, onboardingTurns: session.onboardingTurns, procrastinationType: null },
        data: {
          procrastinationType: analysis.diagnosis.procrastinationType,
          onboardingComplete: true,
          onboardingTurns: turnNumber,
        },
      });
      if (completed.count !== 1) {
        throw new AppException('INVALID_STATE', 'Onboarding was already completed by another request.');
      }
      try {
        await this.workspaces.saveAcceptedPlan(sessionId, plan, discovery, practicality.score, {
          language,
          text: localizedSummary,
        });
        const existingGoal = await this.prisma.goal.findFirst({
          where: { sessionId, status: 'ACTIVE' },
          orderBy: { createdAt: 'asc' },
        });
        if (!existingGoal) {
          await this.vault.createGoal(sessionId, {
            title: goalTitle,
            category: goalCategory,
            proofRule: plan.proofRule || goalProofRule,
            language,
          });
        }
      } catch (error) {
        // Release the claim if persistence failed so the user can retry cleanly.
        await this.prisma.session.updateMany({
          where: { id: sessionId, onboardingTurns: turnNumber, procrastinationType: analysis.diagnosis.procrastinationType },
          data: { procrastinationType: null, onboardingComplete: false, onboardingTurns: session.onboardingTurns },
        });
        throw error;
      }
      session = await this.requireSession(sessionId);
      const totalDays = session.durationDays;
      const remainderInr = session.planRemainderInr;
      const stakeText =
        remainderInr > 0
          ? `₹${allocatedInr} locked for ${totalDays} days (about ₹${session.dailyBudgetInr}/day; final day includes the ₹${remainderInr} remainder).`
          : `₹${allocatedInr} locked for ${totalDays} days at ₹${session.dailyBudgetInr}/day.`;
      replies.push(
        await this.addAssistantMessage(
          sessionId,
          {
            text: analysis.reply,
            cardType: 'diagnosis',
            cardPayload: {
              procrastinationType: analysis.diagnosis.procrastinationType,
              title: analysis.diagnosis.title,
              summary: analysis.diagnosis.summary,
              dailyBehavior: analysis.diagnosis.dailyBehavior,
              confidence: analysis.diagnosis.confidence,
            },
            suggestions: analysis.suggestions,
          },
          { language, localized: true },
        ),
      );
      const todayItems = plan.days[0]?.items ?? [];
      replies.push(
        await this.addAssistantMessage(
          sessionId,
          {
            text: `Plan ready. ${stakeText} Your Today's checklist is ready.`,
            cardType: 'practicality',
            cardPayload: {
              verdict: 'accepted',
              score: practicality.score,
              title: 'Practicality check passed',
              reason: practicality.reason,
              summary: plan.summary,
              timeframeDays: discovery.timeframeDays,
              dailyMinutes: discovery.dailyMinutes,
              allocatedInr,
              totalDays,
              todayItems,
              counterProposal: null,
            },
            suggestions: analysis.suggestions,
          },
          { language, localized: false, skipKeys: ['verdict'] },
        ),
      );
      try {
        await this.workspaces.ensureTodayChecklist(sessionId);
      } catch (error) {
        this.logger.warn(`Checklist materialization failed: ${String(error)}`);
      }
      return { userMessage, replies, session: toSessionDto(session) };
    }

    const goal = activeGoals[0] ?? null;
    if (goal) await this.vault.ensureTodayEnvelopes(sessionId);
    let checklistTitles: string[] = [];
    try {
      const checklist = await this.workspaces.ensureTodayChecklist(sessionId);
      checklistTitles = checklist.items.map((item) => item.title);
    } catch (error) {
      this.logger.warn(`Checklist context load failed: ${String(error)}`);
    }
    const todayStr = istDateKey();
    const todayEnvelope = goal
      ? await this.prisma.dailyEnvelope.findUnique({
          where: { goalId_dateIst_kind: { goalId: goal.id, dateIst: todayStr, kind: 'DAILY' } },
        })
      : null;
    const historyRows = await this.prisma.message.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    const history = historyRows
      .reverse()
      .map((message) => ({ role: message.role.toLowerCase() as 'user' | 'assistant', text: message.text }));
    const analysis = await this.sarvam.analyzeMessage({
      history,
      userText: text,
      goalTitle: goal?.title ?? null,
      diagnosisType: session.procrastinationType,
      language,
      streak: session.currentStreak,
      unlockedInr: session.vaultUnlockedInr,
      lockedInr: session.vaultLockedInr,
      proofRule: goal?.proofRule ?? null,
      miniGoal: todayEnvelope?.downscaleAccepted ? todayEnvelope.miniGoal : null,
      checklist: checklistTitles,
      practicalityScore: session.practicalityScore,
    });

    if (!analysis.meaningful || analysis.intent === 'gibberish' || analysis.intent === 'off_topic') {
      replies.push(
        await this.addAssistantMessage(
          sessionId,
          { text: analysis.reply, suggestions: analysis.suggestions },
          { language, localized: true },
        ),
      );
      session = await this.requireSession(sessionId);
      return { userMessage, replies, session: toSessionDto(session) };
    }

    if (analysis.intent === 'goal_change' && analysis.newGoal) {
      if (goal) {
        const pushGoalChangeBlock = async (message: string) => {
          replies.push(
            await this.addAssistantMessage(
              sessionId,
              { text: message, suggestions: [] },
              { language, localized: false },
            ),
          );
          session = await this.requireSession(sessionId);
          return { userMessage, replies, session: toSessionDto(session) };
        };
        // Never rewrite a settled goal or a day that already has a proof in progress.
        if (todayEnvelope && todayEnvelope.status !== 'LOCKED') {
          return pushGoalChangeBlock(
            "Today's goal is already settled. Start a new goal session to work on a different goal.",
          );
        }
        let proofInProgress = false;
        try {
          const currentChecklist = await this.workspaces.ensureTodayChecklist(sessionId);
          proofInProgress = currentChecklist.items.some((item) => item.status !== 'pending');
        } catch (error) {
          this.logger.warn(`Goal change checklist load failed: ${String(error)}`);
        }
        if (proofInProgress) {
          return pushGoalChangeBlock(
            "You already have a proof in progress for today's goal. Finish today's proof, or start a new goal session for a different goal.",
          );
        }
        // One goal per workspace: revise the active goal and regenerate its plan + today's checklist.
        const currentPlan = this.workspaces.parsePlan(session);
        const discovery = {
          timeframeDays: analysis.timeframeDays ?? currentPlan?.timeframeDays ?? session.durationDays,
          dailyMinutes: analysis.dailyMinutes ?? currentPlan?.dailyMinutes ?? 30,
        };
        const practicality = await this.workspaces.practicalityCheck(
          analysis.newGoal.title,
          discovery,
          [goal.title, text],
        );
        if (practicality.verdict === 'rejected') {
          return pushGoalChangeBlock(
            `That new goal looks too ambitious for ${discovery.timeframeDays} days at ${discovery.dailyMinutes} minutes a day. Keep your current goal or send a smaller version of the new goal.`,
          );
        }
        const planGoalTitle = await this.canonicalPlanGoalTitle(analysis.newGoal.title, language);
        const plan = await this.workspaces.generatePlan(
          planGoalTitle,
          analysis.newGoal.category,
          analysis.newGoal.proofRule,
          discovery.timeframeDays,
        );
        let localizedSummary = plan.summary;
        if (language !== 'en-IN') {
          try {
            localizedSummary = await this.localization.localizeText(plan.summary, language);
          } catch (error) {
            this.logger.warn(`Goal change plan summary localization failed: ${String(error)}`);
          }
        }
        await this.workspaces.saveAcceptedPlan(sessionId, plan, discovery, practicality.score, {
          language,
          text: localizedSummary,
        });
        await this.prisma.goal.update({
          where: { id: goal.id },
          data: {
            title: analysis.newGoal.title,
            sourceTitle: analysis.newGoal.title,
            sourceLanguage: language,
            category: analysis.newGoal.category.toUpperCase() as 'READING' | 'CLEANING' | 'FITNESS' | 'STUDY' | 'CUSTOM',
            proofRule: plan.proofRule || analysis.newGoal.proofRule,
          },
        });
        // Replace only pending checklist rows; checked/held rows block goal change above.
        const dateIst = istDateKey();
        await this.prisma.checklistItem.deleteMany({
          where: { sessionId, dateIst, status: 'PENDING' },
        });
        try {
          await this.workspaces.ensureTodayChecklist(sessionId);
          await this.vault.ensureTodayEnvelopes(sessionId);
        } catch (error) {
          this.logger.warn(`Goal change checklist/envelope regeneration failed: ${String(error)}`);
        }
      } else {
        await this.vault.createGoal(sessionId, {
          title: analysis.newGoal.title,
          category: analysis.newGoal.category,
          proofRule: analysis.newGoal.proofRule,
          language,
        });
      }
      replies.push(
        await this.addAssistantMessage(
          sessionId,
          { text: analysis.reply, suggestions: analysis.suggestions },
          { language, localized: true },
        ),
      );
      session = await this.requireSession(sessionId);
      return { userMessage, replies, session: toSessionDto(session) };
    }

    // Second chance: Prism overload check runs for general/proof_help messages too, so a
    // genuine overload phrase (even in Punjabi or Hinglish when the intent classifier says
    // "general") still gets the Smart Downscale offer.
    let effective = analysis;
    if (goal && analysis.intent !== 'stuck' && analysis.intent !== 'goal_change') {
      const overload = await this.sarvam.overloadCheck(text, goal.title);
      // Three independent multilingual signals: Prism probability + 105B overload label +
      // dedicated excuse classifier when the message hints at an excuse (any script).
      const llmGenuine = effective.intent === 'excuse' && effective.overload === 'genuine';
      let genuine = overload.verdict === 'genuine_overload' || llmGenuine;
      const excuseHint = /exam|paper|test|fever|sick|ill|hospital|travel|trip|emergency|wedding|shaadi|bimar|bukhar|pressure|overwhelm|stress|tension|poora nahi|nahi ho pay|पेपर|परीक्षा|बुखार|बीमार|दबाव|तनाव|पूरा नहीं|नहीं हो पा|ਕੱਲ੍ਹ|ਪੇਪਰ|ਇਮਤਿਹਾਨ|ਬੁਖਾਰ|ਬੀਮਾਰ|ਦਬਾਅ|ਤਣਾਅ|ਪੂਰੇ ਨਹੀਂ|ਨਹੀਂ ਹੋ|kal exam|kal paper|lazy|bored|baad me|reels|scroll|man nahi|मन नहीं|मूड|ਬਾਅਦ|ਮਨ ਨਹੀਂ/i;
      let classifierGenuine = false;
      if (!genuine && (effective.intent === 'excuse' || (analysis.intent !== 'proof_help' && excuseHint.test(text)))) {
        try {
          const second = await this.sarvam.classifyExcuse(text, goal.title, language);
          if (second.overload === 'genuine') {
            genuine = true;
            classifierGenuine = true;
            effective = {
              ...effective,
              intent: 'excuse',
              overload: 'genuine',
              reply: second.reply || effective.reply,
              reason: second.reason || effective.reason,
              miniGoal: second.miniGoal || effective.miniGoal,
              suggestions: effective.suggestions.length ? effective.suggestions : second.suggestions,
            };
          } else if (effective.intent === 'general') {
            effective = {
              ...effective,
              reply: second.reply || effective.reply,
              suggestions: effective.suggestions.length ? effective.suggestions : second.suggestions,
            };
          }
        } catch (error) {
          this.logger.warn(`classifyExcuse failed: ${String(error)}`);
        }
      }
      if (genuine) {
        const miniGoal =
          effective.miniGoal?.trim() || (await this.localization.localizeText(overload.miniGoal, language));
        const reason =
          effective.reason?.trim() || (await this.localization.localizeText(overload.reason, language));
        const offered = await this.vault.offerDownscale(goal.id, miniGoal);
        if (offered) {
          const envelopeAmount = offered.envelope.amountInr;
          const unlockInr = Math.min(10, envelopeAmount);
          const rolloverInr = Math.max(0, envelopeAmount - unlockInr);
          replies.push(
            await this.addAssistantMessage(
              sessionId,
              {
                text: effective.reply,
                cardType: 'downscale',
                cardPayload: {
                  goalId: goal.id,
                  envelopeId: offered.envelope.id,
                  originalGoal: goal.title,
                  miniGoal,
                  reason,
                  overloadScore: Math.max(overload.score, llmGenuine || classifierGenuine ? 0.7 : 0),
                  unlockInr,
                  rolloverInr,
                  accepted: false,
                },
                suggestions: effective.suggestions,
              },
              { language, localized: true },
            ),
          );
          session = await this.requireSession(sessionId);
          return { userMessage, replies, session: toSessionDto(session) };
        }
      }
      if (effective.intent === 'excuse') {
        replies.push(
          await this.addAssistantMessage(
            sessionId,
            { text: effective.reply, suggestions: effective.suggestions },
            { language, localized: true },
          ),
        );
        session = await this.requireSession(sessionId);
        return { userMessage, replies, session: toSessionDto(session) };
      }
    }

    if (analysis.intent === 'stuck' && goal) {
      const plan = await this.sarvam.firstStep(text, goal.title, language);
      replies.push(
        await this.addAssistantMessage(
          sessionId,
          {
            text: analysis.reply,
            cardType: 'first_step',
            cardPayload: {
              goalTitle: goal.title,
              steps: plan.steps,
              extractedSummary: plan.summary,
              briefScript: plan.briefScript,
              audioUrl: null,
              durationSeconds: 0,
            },
            suggestions: analysis.suggestions,
          },
          { language, localized: true },
        ),
      );
      session = await this.requireSession(sessionId);
      return { userMessage, replies, session: toSessionDto(session) };
    }

    replies.push(
      await this.addAssistantMessage(
        sessionId,
        { text: effective.reply, suggestions: effective.suggestions },
        { language, localized: true },
      ),
    );
    session = await this.requireSession(sessionId);
    return { userMessage, replies, session: toSessionDto(session) };
  }

  async acceptDownscale(sessionId: string, envelopeId: string, accept: boolean) {
    const session = await this.requireSession(sessionId);
    const result = await this.vault.respondDownscale(sessionId, envelopeId, accept);
    const unlockInr = Math.min(10, result.envelope.amountInr);
    const unlockSafe = unlockInr;
    const rolloverInr = Math.max(0, result.envelope.amountInr - unlockSafe);
    const language = session.preferredLanguage;
    let text: string;
    if (result.accepted) {
      // Translate English fragments separately, then join with the already-localized mini-goal.
      const prefix = language === 'en-IN' ? 'Mini-goal accepted:' : await this.localization.localizeText('Mini-goal accepted:', language);
      const suffix =
        language === 'en-IN'
          ? `Finish it and send proof. On verification ₹${unlockSafe} unlocks and ₹${rolloverInr} rolls over to your buffer day.`
          : await this.localization.localizeText(
              `Finish it and send proof. On verification ₹${unlockSafe} unlocks and ₹${rolloverInr} rolls over to your buffer day.`,
              language,
            );
      text = `${prefix} "${result.miniGoal ?? ''}". ${suffix}`;
      const message = await this.addAssistantMessage(
        sessionId,
        { text },
        { language, localized: true },
      );
      return { messages: [message], session: result.session };
    }
    text = 'No problem. Today\'s full goal stays open. Send proof when you finish.';
    const message = await this.addAssistantMessage(sessionId, { text }, { language, localized: false });
    return { messages: [message], session: result.session };
  }

  async recalibrate(
    sessionId: string,
    input: { action: 'shrink_goal' | 'update_diagnosis' | 'keep_going'; procrastinationType?: string; newDailyBudgetInr?: number },
  ) {
    await this.requireSession(sessionId);
    const session = await this.vault.recalibrate(sessionId, input);
    let text = 'Plan kept as is. Miss counter reset — one small step today still counts.';
    if (input.action === 'shrink_goal') {
      text = `Daily target shrunk to ₹${session.dailyBudgetInr}. Smaller target, same streak.`;
    } else if (input.action === 'update_diagnosis') {
      text = 'Coaching style updated. I will adapt today\'s push to your new pattern.';
    }
    const message = await this.addAssistantMessage(sessionId, { text });
    return { message, session };
  }
}
