import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { AppException } from '../common/errors/app.exception';
import { istDateKey } from '../common/ist';
import { toChatMessageDto, toSessionDto } from '../common/mappers';
import { PrismaService } from '../common/prisma.service';
import { SarvamService } from '../sarvam/sarvam.service';
import {
  MOCK_HANDWRITTEN_TEXT,
  MOCK_PDF_TEXT,
  mockFirstStep,
  mockOverloadCheck,
} from '../sarvam/sarvam.mock';
import { VaultService } from '../vault/vault.service';
import { ChatService } from '../chat/chat.service';

export const DEMO_PRESETS = [
  {
    key: 'pdf_first_step',
    title: 'Stuck on a boring PDF',
    description: 'First-Step agent turns a chapter into a 45-second audio brief and 3 micro-steps.',
  },
  {
    key: 'genuine_excuse_downscale',
    title: 'Genuine excuse',
    description: '"Kal exam hai" — Prism detects real overload and offers a 2-page mini-goal (₹10 unlock + ₹10 rollover).',
  },
  {
    key: 'valid_handwritten_unlock',
    title: 'Valid handwritten notes',
    description: 'Handwritten summary is read, a content follow-up is answered, Prism verifies and unlocks +₹20.',
  },
  {
    key: 'fake_recycled_rejected',
    title: 'Fake or recycled photo',
    description: 'A recycled photo is caught by dHash, Clef and Prism and rejected with an exact reason.',
  },
] as const;

export type PresetKey = (typeof DEMO_PRESETS)[number]['key'];

@Injectable()
export class DemoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: VaultService,
    private readonly chat: ChatService,
    private readonly sarvam: SarvamService,
  ) {}

  listPresets() {
    return { presets: DEMO_PRESETS.map((preset) => ({ ...preset })) };
  }

  private async seedBasics(
    sessionId: string,
    input: { title: string; category: string; proofRule: string; diagnosisType: string },
  ) {
    const created = await this.vault.createGoal(sessionId, {
      title: input.title,
      category: input.category,
      proofRule: input.proofRule,
    });
    await this.prisma.session.update({
      where: { id: sessionId },
      data: {
        procrastinationType: input.diagnosisType,
        onboardingComplete: true,
        onboardingTurns: 3,
      },
    });
    return created;
  }

  private async userMessage(sessionId: string, text: string) {
    return this.chat.addMessage(sessionId, 'USER', { text });
  }

  async runPreset(key: string) {
    if (!DEMO_PRESETS.some((preset) => preset.key === key)) {
      throw new AppException('NOT_FOUND', 'Unknown demo preset.');
    }
    const session = await this.vault.createSession({
      isDemo: true,
      preferredLanguage: 'hi-IN',
      name: `Demo · ${key}`,
    });
    const sessionId = session.id;
    const messages: ReturnType<typeof toChatMessageDto>[] = [];

    if (key === 'pdf_first_step') {
      const goalTitle = 'Read Chapter 3: Habit Loops';
      const basics = await this.seedBasics(sessionId, {
        title: goalTitle,
        category: 'reading',
        proofRule: 'A fresh photo of the page notes or a voice explanation.',
        diagnosisType: 'blank_page_freeze',
      });
      const plan = mockFirstStep(MOCK_PDF_TEXT, goalTitle);
      const audio = this.sarvam.cacheMockAudio(plan.briefScript, 'hi-IN');
      messages.push(await this.userMessage(sessionId, 'This PDF chapter is so boring. I keep opening Instagram instead of starting.'));
      messages.push(
        await this.chat.addAssistantMessage(sessionId, {
          text: `Let's break the freeze on "${goalTitle}". I read the chapter and built a 45-second audio brief plus three tiny steps. Do only step one now.`,
        }),
      );
      messages.push(
        await this.chat.addAssistantMessage(sessionId, {
          text: `First-step brief ready for "${goalTitle}". Listen to the brief, then do just step one.`,
          audioUrl: audio.audioUrl,
          cardType: 'first_step',
          cardPayload: {
            goalTitle,
            steps: plan.steps,
            extractedSummary: plan.summary,
            briefScript: plan.briefScript,
            audioUrl: audio.audioUrl,
            durationSeconds: 3,
          },
        }),
      );
      void basics;
    } else if (key === 'genuine_excuse_downscale') {
      const goalTitle = 'Read 10 pages of History';
      const basics = await this.seedBasics(sessionId, {
        title: goalTitle,
        category: 'reading',
        proofRule: 'A fresh photo of the reading notes or highlighted pages.',
        diagnosisType: 'overwhelm',
      });
      const excuse = 'Kal exam hai, 10 page nahi ho payenge. Bahut pressure hai.';
      const overload = mockOverloadCheck(excuse, goalTitle);
      const offered = await this.vault.offerDownscale(basics.goal.id, overload.miniGoal);
      if (!offered) throw new AppException('INVALID_STATE', 'Could not create the demo downscale offer.');
      messages.push(await this.userMessage(sessionId, excuse));
      messages.push(
        await this.chat.addAssistantMessage(sessionId, {
          text: `Today feels heavy. ${overload.reason} Want to switch to a smaller goal: "${overload.miniGoal}"?`,
          cardType: 'downscale',
          cardPayload: {
            goalId: basics.goal.id,
            envelopeId: offered.envelope.id,
            originalGoal: goalTitle,
            miniGoal: overload.miniGoal,
            reason: overload.reason,
            overloadScore: overload.score,
            unlockInr: 10,
            rolloverInr: 10,
            accepted: false,
          },
        }),
      );
    } else if (key === 'valid_handwritten_unlock') {
      const goalTitle = "Write today's biology notes";
      const basics = await this.seedBasics(sessionId, {
        title: goalTitle,
        category: 'study',
        proofRule: 'A fresh photo of handwritten notes covering the chapter.',
        diagnosisType: 'perfectionism',
      });
      const envelopeId = basics.envelope?.id ?? ''; if (!envelopeId) throw new AppException('INVALID_STATE', 'Demo envelope missing.');
      const question = 'Explain the second point you wrote in your own words in one line.';
      const answer = 'The second point says mitochondria makes ATP, which is the energy currency of the cell.';
      const score = 92;
      const reasoning = 'Photo matches handwritten notes, extracted text shows real work, and the follow-up answer correctly references the second point.';
      const dhash = createHash('sha1').update('pakkakar-demo-valid-notes').digest('hex').slice(0, 16);
      const proof = await this.prisma.$transaction(async (tx) => {
        await this.vault.unlockForVerifiedProof(tx, sessionId, envelopeId);
        const createdProof = await tx.proofSubmission.create({
          data: {
            sessionId,
            goalId: basics.goal.id,
            envelopeId,
            imageDhash: dhash,
            extractedText: MOCK_HANDWRITTEN_TEXT,
            clefScoresJson: { relevance: 0.93, authenticity: 0.95 },
            followupQuestion: question,
            followupAnswer: answer,
            finalStatus: 'VERIFIED',
            confidence: score,
            prismVerdictJson: { score, reasoning },
          },
        });
        await tx.progressCard.create({
          data: {
            sessionId,
            goalId: basics.goal.id,
            proofId: createdProof.id,
            title: `${goalTitle} — ${istDateKey()}`,
            extractedText: MOCK_HANDWRITTEN_TEXT,
            language: 'hi-IN',
          },
        });
        return createdProof;
      });
      messages.push(await this.userMessage(sessionId, "I finished today's biology notes by hand. Sending the proof photo."));
      messages.push(
        await this.chat.addAssistantMessage(sessionId, {
          text: `Proof received for "${goalTitle}". One quick check before I unlock today's reward.`,
          cardType: 'proof_request',
          cardPayload: {
            submissionId: proof.id,
            goalId: basics.goal.id,
            envelopeId,
            mode: 'followup',
            question,
            instruction: 'Answer in one line by text or voice.',
            retryAllowed: false,
          },
        }),
      );
      messages.push(await this.userMessage(sessionId, answer));
      messages.push(
        await this.chat.addAssistantMessage(sessionId, {
          text: 'Verified: +₹20 unlocked. Saved to your Progress Vault.',
          cardType: 'verification_result',
          cardPayload: {
            submissionId: proof.id,
            goalId: basics.goal.id,
            envelopeId,
            verdict: 'verified',
            confidence: score,
            title: 'Verified +₹20',
            reason: reasoning,
            unlockedInr: 20,
            rolledOverInr: 0,
            retryAvailable: false,
            steps: [
              { key: 'dhash', label: 'Image uniqueness', status: 'passed', detail: 'Fresh photo, not a duplicate.' },
              { key: 'clef', label: 'Visual authenticity', status: 'passed', detail: 'Scene match 93%, authenticity 95%.' },
              { key: 'document_ai', label: 'Content extraction', status: 'passed', detail: 'Read handwritten notes (3 bullet points).' },
              { key: 'followup', label: 'Live cross-check', status: 'passed', detail: 'Follow-up answer matched the second point.' },
              { key: 'prism', label: 'Prism verdict', status: 'passed', detail: `Calibrated confidence ${score}%.` },
            ],
          },
        }),
      );
    } else {
      const goalTitle = 'Clean my desk';
      const basics = await this.seedBasics(sessionId, {
        title: goalTitle,
        category: 'cleaning',
        proofRule: 'A fresh photo of the cleaned desk.',
        diagnosisType: 'distraction_loop',
      });
      const envelopeId = basics.envelope?.id ?? '';
      if (!envelopeId) throw new AppException('INVALID_STATE', 'Demo envelope missing.');
      const dhash = createHash('sha1').update('pakkakar-demo-recycled').digest('hex').slice(0, 16);
      const proof = await this.prisma.proofSubmission.create({
        data: {
          sessionId,
          goalId: basics.goal.id,
          envelopeId,
          imageDhash: dhash,
          extractedText: '',
          clefScoresJson: { relevance: 0.18, authenticity: 0.24 },
          finalStatus: 'REJECTED',
          confidence: 12,
          failureReason: 'Recycled/unrelated photo detected.',
          prismVerdictJson: { score: 12, reasoning: 'dHash near-match plus low Clef scene match.' },
        },
      });
      messages.push(await this.userMessage(sessionId, 'Desk is clean, here is the photo.'));
      messages.push(
        await this.chat.addAssistantMessage(sessionId, {
          text: 'Not verified: this photo was already submitted before and does not show your desk.',
          cardType: 'verification_result',
          cardPayload: {
            submissionId: proof.id,
            goalId: basics.goal.id,
            envelopeId,
            verdict: 'rejected',
            confidence: 12,
            title: 'Recycled photo rejected',
            reason: 'dHash matches an earlier proof photo (Hamming distance 2), and Clef scene match is only 18%.',
            unlockedInr: 0,
            rolledOverInr: 0,
            retryAvailable: false,
            steps: [
              { key: 'dhash', label: 'Image uniqueness', status: 'failed', detail: 'Matches an earlier proof photo.' },
              { key: 'clef', label: 'Visual authenticity', status: 'failed', detail: 'Scene match 18%, authenticity 24%.' },
              { key: 'document_ai', label: 'Content extraction', status: 'info', detail: 'No readable work found in the image.' },
              { key: 'followup', label: 'Live cross-check', status: 'skipped', detail: 'Stopped after visual reject.' },
              { key: 'prism', label: 'Prism verdict', status: 'failed', detail: 'Calibrated confidence 12% (below 60%).' },
            ],
          },
        }),
      );
    }

    const freshSession = await this.prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    const vault = await this.vault.getVault(sessionId);
    return {
      session: toSessionDto(freshSession),
      messages,
      vault,
    };
  }
}
