import { Injectable } from '@nestjs/common';
import type { MessageRole } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import {
  toChatMessageDto,
  toGoalDto,
  toProgressCardDto,
  toSessionDto,
} from '../common/mappers';
import { PrismaService } from '../common/prisma.service';
import { SarvamService } from '../sarvam/sarvam.service';
import { VaultService } from '../vault/vault.service';

const ONBOARDING_TURNS_REQUIRED = 3;

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: VaultService,
    private readonly sarvam: SarvamService,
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
      audioUrl?: string | null;
      cardType?: string | null;
      cardPayload?: Record<string, unknown> | null;
    },
  ) {
    const message = await this.prisma.message.create({
      data: {
        sessionId,
        role,
        text: data.text,
        audioUrl: data.audioUrl ?? null,
        cardType: data.cardType ?? null,
        cardPayloadJson: data.cardPayload ? (data.cardPayload as never) : undefined,
      },
    });
    return toChatMessageDto(message);
  }

  async addAssistantMessage(
    sessionId: string,
    data: {
      text: string;
      audioUrl?: string | null;
      cardType?: string | null;
      cardPayload?: Record<string, unknown> | null;
    },
  ) {
    return this.addMessage(sessionId, 'ASSISTANT', data);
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
    const userMessage = await this.addMessage(sessionId, 'USER', { text });
    const replies: ReturnType<typeof toChatMessageDto>[] = [];

    const existingActiveGoals = await this.prisma.goal.findMany({
      where: { sessionId, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });
    if (!session.procrastinationType && existingActiveGoals.length === 0) {
      const turns = session.onboardingTurns + 1;
      if (turns < ONBOARDING_TURNS_REQUIRED) {
        const claimed = await this.prisma.session.updateMany({
          where: { id: sessionId, onboardingTurns: session.onboardingTurns, procrastinationType: null },
          data: { onboardingTurns: turns },
        });
        if (claimed.count !== 1) {
          throw new AppException('INVALID_STATE', 'Another onboarding message is being processed. Try again.');
        }
        session = await this.requireSession(sessionId);
        const prompt =
          turns === 1
            ? 'Namaste! I am PakkaKar. Tell me one goal you want to finish today, and by when.'
            : 'Got it. What usually stops you when you sit down to start: blank mind, too much pressure, phone distraction, or wanting it perfect?';
        replies.push(await this.addAssistantMessage(sessionId, { text: prompt }));
        return { userMessage, replies, session: toSessionDto(session) };
      }
      const userMessages = await this.prisma.message.findMany({
        where: { sessionId, role: 'USER' },
        orderBy: { createdAt: 'asc' },
      });
      const turnsText = userMessages.map((message) => message.text);
      const [diagnosis, goalExtraction] = await Promise.all([
        this.sarvam.diagnose(turnsText),
        this.sarvam.extractGoal(turnsText),
      ]);
      const existingGoal = await this.prisma.goal.findFirst({
        where: { sessionId, status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
      });
      let goalTitle = existingGoal?.title ?? '';
      let todayAmount = 0;
      if (!existingGoal) {
        const created = await this.vault.createGoal(sessionId, {
          title: goalExtraction.title,
          category: goalExtraction.category,
          proofRule: goalExtraction.proofRule,
        });
        goalTitle = created.goal.title;
        todayAmount = created.envelope?.amountInr ?? 0;
      } else {
        const vault = await this.vault.getVault(sessionId);
        todayAmount =
          vault.envelopes.find((env) => env.goalId === existingGoal.id && env.status === 'locked')?.amountInr ?? 0;
      }
      const completed = await this.prisma.session.updateMany({
        where: { id: sessionId, onboardingTurns: session.onboardingTurns, procrastinationType: null },
        data: {
          procrastinationType: diagnosis.procrastinationType,
          onboardingComplete: true,
          onboardingTurns: turns,
        },
      });
      if (completed.count !== 1) {
        throw new AppException('INVALID_STATE', 'Onboarding was already completed by another request.');
      }
      session = await this.requireSession(sessionId);
      replies.push(
        await this.addAssistantMessage(sessionId, {
          text: `Diagnosis: ${diagnosis.title}. ${diagnosis.summary}`,
          cardType: 'diagnosis',
          cardPayload: {
            procrastinationType: diagnosis.procrastinationType,
            title: diagnosis.title,
            summary: diagnosis.summary,
            dailyBehavior: diagnosis.dailyBehavior,
            confidence: diagnosis.confidence,
          },
        }),
      );
      replies.push(
        await this.addAssistantMessage(sessionId, {
          text: `Goal set: "${goalTitle}". Today's envelope is ₹${todayAmount} — finish the work and send a fresh proof photo or voice note.`,
        }),
      );
      return { userMessage, replies, session: toSessionDto(session) };
    }

    const activeGoals = await this.prisma.goal.findMany({
      where: { sessionId, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });
    if (!activeGoals.length) {
      const extraction = await this.sarvam.extractGoal([text]);
      const created = await this.vault.createGoal(sessionId, {
        title: extraction.title,
        category: extraction.category,
        proofRule: extraction.proofRule,
      });
      const envelopeNote = created.envelope
        ? `Today's envelope is ₹${created.envelope.amountInr} — send a fresh proof photo when you finish.`
        : 'No funded envelope is left in this plan window.';
      replies.push(
        await this.addAssistantMessage(sessionId, {
          text: `Goal set: "${created.goal.title}". ${envelopeNote}`,
        }),
      );
      return { userMessage, replies, session: created.session };
    }

    const goal = activeGoals[0];
    await this.vault.ensureTodayEnvelopes(sessionId);
    const overload = await this.sarvam.overloadCheck(text, goal.title);
    if (overload.verdict === 'genuine_overload') {
      const offered = await this.vault.offerDownscale(goal.id, overload.miniGoal);
      if (offered) {
        const envelopeAmount = offered.envelope.amountInr;
        const unlockInr = Math.min(10, envelopeAmount);
        const rolloverInr = Math.max(0, envelopeAmount - unlockInr);
        replies.push(
          await this.addAssistantMessage(sessionId, {
            text: `Today feels heavy. ${overload.reason} Want to switch to a smaller goal: "${overload.miniGoal}"?`,
            cardType: 'downscale',
            cardPayload: {
              goalId: goal.id,
              envelopeId: offered.envelope.id,
              originalGoal: goal.title,
              miniGoal: overload.miniGoal,
              reason: overload.reason,
              overloadScore: overload.score,
              unlockInr,
              rolloverInr,
              accepted: false,
            },
          }),
        );
        session = await this.requireSession(sessionId);
        return { userMessage, replies, session: toSessionDto(session) };
      }
    }

    const stuckPattern = /\b(stuck|boring|bore|freeze|frozen|can'?t start|how to start|kahan se|confus|help me start|blank)\b/i;
    if (stuckPattern.test(text)) {
      const plan = await this.sarvam.firstStep(text, goal.title, session.preferredLanguage);
      replies.push(
        await this.addAssistantMessage(sessionId, {
          text: `Here is a tiny first step for "${goal.title}". Do just step one now.`,
          cardType: 'first_step',
          cardPayload: {
            goalTitle: goal.title,
            steps: plan.steps,
            extractedSummary: plan.summary,
            briefScript: plan.briefScript,
            audioUrl: null,
            durationSeconds: 0,
          },
        }),
      );
      session = await this.requireSession(sessionId);
      return { userMessage, replies, session: toSessionDto(session) };
    }

    const history = await this.prisma.message.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'desc' },
      take: 8,
    });
    const recent = history
      .reverse()
      .map((message) => ({ role: message.role.toLowerCase() as 'user' | 'assistant', text: message.text }));
    const replyText = await this.sarvam.chatReply(recent, text, {
      hasGoal: true,
      goalTitle: goal.title,
      diagnosisType: session.procrastinationType,
    });
    replies.push(await this.addAssistantMessage(sessionId, { text: replyText }));
    session = await this.requireSession(sessionId);
    return { userMessage, replies, session: toSessionDto(session) };
  }

  async acceptDownscale(sessionId: string, envelopeId: string, accept: boolean) {
    await this.requireSession(sessionId);
    const result = await this.vault.respondDownscale(sessionId, envelopeId, accept);
    const unlockInr = Math.min(10, result.envelope.amountInr);
    const rolloverInr = Math.max(0, result.envelope.amountInr - unlockInr);
    const text = result.accepted
      ? `Mini-goal accepted: "${result.miniGoal}". Finish it and send proof. On verification ₹${unlockInr} unlocks and ₹${rolloverInr} rolls over to your buffer day.`
      : 'No problem. Today\'s full goal stays open. Send proof when you finish.';
    const message = await this.addAssistantMessage(sessionId, { text });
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
      text = `Coaching style updated to ${session.procrastinationType?.replace(/_/g, ' ')}. I will adapt today's push.`;
    }
    const message = await this.addAssistantMessage(sessionId, { text });
    return { message, session };
  }
}
