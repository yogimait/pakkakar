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
import { isSupportedLanguage } from '../sarvam/sarvam.types';
import { VaultService } from '../vault/vault.service';

const ONBOARDING_TURNS_REQUIRED = 3;

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: VaultService,
    private readonly sarvam: SarvamService,
    private readonly localization: LocalizationService,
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
    return {
      session: toSessionDto(session),
      goals: goals.map(toGoalDto),
      messages: messages.map(toChatMessageDto),
    };
  }

  async updateLanguage(sessionId: string, preferredLanguage: string) {
    if (!isSupportedLanguage(preferredLanguage)) {
      throw new AppException('VALIDATION_FAILED', 'preferredLanguage is not one of the supported languages.');
    }
    const session = await this.requireSession(sessionId);
    if (session.preferredLanguage !== preferredLanguage) {
      // Keep vault/progress titles consistent with the newly selected language.
      const goals = await this.prisma.goal.findMany({ where: { sessionId }, select: { id: true, title: true } });
      for (const goal of goals) {
        try {
          const [translated] = await this.sarvam.translate([goal.title], preferredLanguage, 'auto');
          if (translated?.trim() && translated.trim() !== goal.title) {
            await this.prisma.goal.update({ where: { id: goal.id }, data: { title: translated.trim().slice(0, 160) } });
          }
        } catch (error) {
          this.logger.warn(`Goal title language sync failed: ${String(error)}`);
        }
      }
      const cards = await this.prisma.progressCard.findMany({
        where: { sessionId },
        select: { id: true, title: true },
      });
      for (const card of cards) {
        try {
          const [translated] = await this.sarvam.translate([card.title], preferredLanguage, 'auto');
          if (translated?.trim() && translated.trim() !== card.title) {
            await this.prisma.progressCard.update({ where: { id: card.id }, data: { title: translated.trim() } });
          }
        } catch (error) {
          this.logger.warn(`Progress title language sync failed: ${String(error)}`);
        }
      }
    }
    const updated = await this.prisma.session.update({
      where: { id: sessionId },
      data: { preferredLanguage },
    });
    return toSessionDto(updated);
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
    const activeGoals = await this.prisma.goal.findMany({
      where: { sessionId, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });

    // Onboarding: every turn is analyzed by the LLM. Gibberish/off-topic does not advance.
    if (!session.procrastinationType && activeGoals.length === 0) {
      const previousUserMessages = await this.prisma.message.findMany({
        where: { sessionId, role: 'USER' },
        orderBy: { createdAt: 'asc' },
        select: { text: true },
      });
      const turns = previousUserMessages.map((message) => message.text);
      const turnNumber = session.onboardingTurns + 1;
      const analysis = await this.sarvam.analyzeOnboarding(turns, language, turnNumber);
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
      if (turnNumber < ONBOARDING_TURNS_REQUIRED) {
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
      if (!analysis.goal || !analysis.diagnosis) {
        throw new AppException('SARVAM_UNAVAILABLE', 'The AI could not complete onboarding. Please send your message again.');
      }
      const existingGoal = await this.prisma.goal.findFirst({
        where: { sessionId, status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
      });
      if (!existingGoal) {
        await this.vault.createGoal(sessionId, {
          title: analysis.goal.title,
          category: analysis.goal.category,
          proofRule: analysis.goal.proofRule,
        });
      }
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
      session = await this.requireSession(sessionId);
      return { userMessage, replies, session: toSessionDto(session) };
    }

    const goal = activeGoals[0] ?? null;
    if (goal) await this.vault.ensureTodayEnvelopes(sessionId);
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
      await this.vault.createGoal(sessionId, {
        title: analysis.newGoal.title,
        category: analysis.newGoal.category,
        proofRule: analysis.newGoal.proofRule,
      });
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
