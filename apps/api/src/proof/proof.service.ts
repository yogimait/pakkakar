import { Injectable } from '@nestjs/common';
import type { DailyEnvelope, Goal, Prisma, ProofSubmission, Session } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import { istDateKey } from '../common/ist';
import { toSessionDto } from '../common/mappers';
import { PrismaService } from '../common/prisma.service';
import { SarvamService } from '../sarvam/sarvam.service';
import { ClefResult } from '../sarvam/sarvam.types';
import { VaultService } from '../vault/vault.service';
import {
  finalRetakeVerdict,
  isDuplicateDhash,
  verdictFromScore,
} from '../vault/ledger.logic';
import { ChatService } from '../chat/chat.service';
import { computeDhash, decodeBase64Payload, toJpegDataUri } from './dhash';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

type ProofWithRelations = ProofSubmission & {
  goal: Goal;
  envelope: DailyEnvelope;
  session: Session;
};

interface StepDto {
  key: 'dhash' | 'clef' | 'document_ai' | 'followup' | 'prism';
  label: string;
  status: 'passed' | 'failed' | 'skipped' | 'info';
  detail: string;
}

function readClef(value: Prisma.JsonValue | null): ClefResult {
  const record = (value ?? {}) as Record<string, unknown>;
  return {
    relevance: Number(record.relevance ?? 0),
    authenticity: Number(record.authenticity ?? 0),
  };
}

function pct(value: number): string {
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}

function clefDetail(clef: ClefResult): string {
  return `Scene match ${pct(clef.relevance)}, authenticity ${pct(clef.authenticity)}.`;
}

@Injectable()
export class ProofService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: VaultService,
    private readonly sarvam: SarvamService,
    private readonly chat: ChatService,
  ) {}

  private decodeImage(imageBase64: string): Buffer {
    if (!imageBase64?.trim()) throw new AppException('VALIDATION_FAILED', 'imageBase64 is required.');
    const buffer = decodeBase64Payload(imageBase64);
    if (!buffer.length) throw new AppException('VALIDATION_FAILED', 'Image is empty.');
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new AppException('VALIDATION_FAILED', 'Image is too large. Keep it under 8 MB.');
    }
    return buffer;
  }

  private async requireProof(proofId: string): Promise<ProofWithRelations> {
    const proof = await this.prisma.proofSubmission.findUnique({
      where: { id: proofId },
      include: { goal: true, envelope: true, session: true },
    });
    if (!proof) throw new AppException('PROOF_NOT_FOUND');
    return proof;
  }

  private async knownHashes(sessionId: string): Promise<string[]> {
    const proofs = await this.prisma.proofSubmission.findMany({
      where: { sessionId },
      select: { imageDhash: true, retakeDhash: true },
    });
    const hashes: string[] = [];
    for (const proof of proofs) {
      if (proof.imageDhash) hashes.push(proof.imageDhash);
      if (proof.retakeDhash) hashes.push(proof.retakeDhash);
    }
    return hashes;
  }

  private async duplicateRejection(
    proof: { id: string; sessionId: string; goalId: string; envelopeId: string },
    rejectionText: string,
  ) {
    const message = await this.chat.addAssistantMessage(proof.sessionId, {
      text: `Not verified: ${rejectionText}`,
      cardType: 'verification_result',
      cardPayload: {
        submissionId: proof.id,
        goalId: proof.goalId,
        envelopeId: proof.envelopeId,
        verdict: 'rejected',
        confidence: 0,
        title: 'Duplicate photo rejected',
        reason: rejectionText,
        unlockedInr: 0,
        rolledOverInr: 0,
        retryAvailable: false,
        steps: [
          { key: 'dhash', label: 'Image uniqueness', status: 'failed', detail: 'Matches a previously submitted photo.' },
          { key: 'clef', label: 'Visual authenticity', status: 'skipped', detail: 'Stopped at duplicate check.' },
          { key: 'document_ai', label: 'Content extraction', status: 'skipped', detail: 'Stopped at duplicate check.' },
          { key: 'followup', label: 'Live cross-check', status: 'skipped', detail: 'Stopped at duplicate check.' },
          { key: 'prism', label: 'Prism verdict', status: 'skipped', detail: 'Deterministic duplicate rejection.' },
        ],
      },
    });
    return { messages: [message], session: await this.vault.getSession(proof.sessionId) };
  }

  async submitProof(goalId: string, dto: { imageBase64: string; mimeType?: string }) {
    const buffer = this.decodeImage(dto.imageBase64);
    let dhash: string;
    let jpegDataUri: string;
    try {
      dhash = await computeDhash(buffer);
      jpegDataUri = await toJpegDataUri(buffer);
    } catch {
      throw new AppException('VALIDATION_FAILED', 'Image could not be read. Send a JPEG, PNG, or WebP photo.');
    }
    const target = await this.vault.getTodayLockedEnvelope(goalId);
    if (!target) {
      throw new AppException('INVALID_STATE', 'Today\'s envelope for this goal is already settled.');
    }
    const { envelope, goalTitle, proofRule, session } = target;

    const hashes = await this.knownHashes(session.id);
    if (isDuplicateDhash(dhash, hashes)) {
      const proof = await this.prisma.proofSubmission.create({
        data: {
          sessionId: session.id,
          goalId,
          envelopeId: envelope.id,
          imageDhash: dhash,
          finalStatus: 'REJECTED',
          confidence: 0,
          failureReason: 'Reused or duplicate photo detected.',
        },
      });
      return this.duplicateRejection(proof, 'This photo is a duplicate of one you already sent. Send a fresh photo taken now.');
    }

    const language = session.preferredLanguage || 'hi-IN';
    const [clef, parsed] = await Promise.all([
      this.sarvam.clefCheck(jpegDataUri, `${goalTitle}. Proof rule: ${proofRule}`, 'proof'),
      this.sarvam.documentParse(buffer, dto.mimeType?.trim() || 'image/jpeg', language),
    ]);
    const extractedText = (parsed.text ?? '').trim();
    const question = await this.sarvam.generateFollowup(extractedText, goalTitle);

    const proof = await this.prisma.proofSubmission.create({
      data: {
        sessionId: session.id,
        goalId,
        envelopeId: envelope.id,
        imageDhash: dhash,
        extractedText,
        clefScoresJson: { relevance: clef.relevance, authenticity: clef.authenticity },
        followupQuestion: question,
        finalStatus: 'PENDING',
      },
    });
    const message = await this.chat.addAssistantMessage(session.id, {
      text: `Proof received for "${goalTitle}". One quick check before I unlock today's reward.`,
      cardType: 'proof_request',
      cardPayload: {
        submissionId: proof.id,
        goalId,
        envelopeId: envelope.id,
        mode: 'followup',
        question,
        instruction: 'Answer in one line by text or voice. I will compare it with what I extracted from your proof.',
        retryAllowed: true,
      },
    });
    return { messages: [message], session: await this.vault.getSession(session.id) };
  }

  private async finalizeVerified(
    proof: ProofWithRelations,
    score: number,
    reasoning: string,
    answer: string,
    isRetake: boolean,
    retakeClef?: ClefResult,
  ) {
    const alreadyHasCard = await this.prisma.progressCard.findUnique({ where: { proofId: proof.id } });
    const { session, unlockedInr, rolledOverInr } = await this.prisma.$transaction(async (tx) => {
      const result = await this.vault.unlockForVerifiedProof(tx, proof.sessionId, proof.envelopeId);
      await tx.proofSubmission.update({
        where: { id: proof.id },
        data: {
          finalStatus: 'VERIFIED',
          confidence: score,
          prismVerdictJson: { score, reasoning },
          failureReason: null,
        },
      });
      if (!alreadyHasCard) {
        const cardText = (proof.extractedText ?? '').trim() || answer.trim() || 'Verified proof';
        await tx.progressCard.create({
          data: {
            sessionId: proof.sessionId,
            goalId: proof.goalId,
            proofId: proof.id,
            title: `${proof.goal.title} — ${istDateKey()}`,
            extractedText: cardText.slice(0, 4000),
            language: proof.session.preferredLanguage,
          },
        });
      }
      return result;
    });

    const originalClef = readClef(proof.clefScoresJson);
    const activeClef = retakeClef ?? originalClef;
    const ocrText = (proof.extractedText ?? '').trim();
    const steps: StepDto[] = [
      { key: 'dhash', label: 'Image uniqueness', status: 'passed', detail: 'Fresh photo, not a duplicate.' },
      {
        key: 'clef',
        label: isRetake ? 'Live retake check' : 'Visual authenticity',
        status: 'passed',
        detail: clefDetail(activeClef),
      },
      {
        key: 'document_ai',
        label: 'Content extraction',
        status: ocrText.length >= 8 ? 'passed' : 'info',
        detail: ocrText.length >= 8 ? `Read ${ocrText.length} characters from the proof.` : 'No readable text found; scene was checked instead.',
      },
      {
        key: 'followup',
        label: 'Live cross-check',
        status: 'passed',
        detail: 'Follow-up answer matched the proof content.',
      },
      { key: 'prism', label: 'Prism verdict', status: 'passed', detail: `Calibrated confidence ${score}%.` },
    ];
    const title = rolledOverInr > 0 ? `Verified +₹${unlockedInr} (mini-goal)` : `Verified +₹${unlockedInr}`;
    const message = await this.chat.addAssistantMessage(proof.sessionId, {
      text: `Verified: +₹${unlockedInr} unlocked${rolledOverInr ? `, ₹${rolledOverInr} rolled over to your buffer day` : ''}. Saved to your Progress Vault.`,
      cardType: 'verification_result',
      cardPayload: {
        submissionId: proof.id,
        goalId: proof.goalId,
        envelopeId: proof.envelopeId,
        verdict: 'verified',
        confidence: score,
        title,
        reason: reasoning || 'Photo, extracted content, and follow-up agree.',
        unlockedInr,
        rolledOverInr,
        retryAvailable: false,
        steps,
      },
    });
    return { message, session: toSessionDto(session) };
  }

  private async rejectedMessage(
    proof: ProofWithRelations,
    score: number,
    reason: string,
    title: string,
    details: { dhashPassed?: boolean; clef?: ClefResult | null; prismPassed?: boolean } = {},
  ) {
    const steps: StepDto[] = [
      {
        key: 'dhash',
        label: 'Image uniqueness',
        status: details.dhashPassed === false ? 'failed' : 'passed',
        detail: details.dhashPassed === false ? 'Duplicate or reused image.' : 'Fresh photo, not a duplicate.',
      },
      {
        key: 'clef',
        label: 'Visual authenticity',
        status: details.clef ? 'passed' : 'info',
        detail: details.clef ? clefDetail(details.clef) : 'Not re-run.',
      },
      { key: 'document_ai', label: 'Content extraction', status: 'info', detail: 'Extracted content stored for review.' },
      { key: 'followup', label: 'Live cross-check', status: 'info', detail: 'Answer did not clear the gate.' },
      { key: 'prism', label: 'Prism verdict', status: 'failed', detail: `Calibrated confidence ${score}%.` },
    ];
    return this.chat.addAssistantMessage(proof.sessionId, {
      text: `Not verified: ${reason}`,
      cardType: 'verification_result',
      cardPayload: {
        submissionId: proof.id,
        goalId: proof.goalId,
        envelopeId: proof.envelopeId,
        verdict: 'rejected',
        confidence: score,
        title,
        reason,
        unlockedInr: 0,
        rolledOverInr: 0,
        retryAvailable: false,
        steps,
      },
    });
  }

  async submitFollowup(
    proofId: string,
    dto: { answerText?: string; audioBase64?: string; mimeType?: string },
  ) {
    const proof = await this.requireProof(proofId);
    if (proof.finalStatus !== 'PENDING') {
      throw new AppException('INVALID_STATE', 'This proof is not waiting for a follow-up answer.');
    }
    if (proof.envelope.status !== 'LOCKED') {
      throw new AppException('INVALID_STATE', 'Today\'s envelope is already settled.');
    }
    let answer = dto.answerText?.trim() ?? '';
    if (!answer && dto.audioBase64?.trim()) {
      const audioBuffer = decodeBase64Payload(dto.audioBase64);
      if (!audioBuffer.length) throw new AppException('VALIDATION_FAILED', 'Voice answer is empty.');
      const transcribed = await this.sarvam.transcribe(
        audioBuffer,
        dto.mimeType?.trim() || 'audio/webm',
        proof.session.preferredLanguage,
      );
      answer = transcribed.transcript.trim();
    }
    if (!answer) {
      throw new AppException('VALIDATION_FAILED', 'Follow-up answer is required (text or voice).');
    }

    const clef = readClef(proof.clefScoresJson);
    const verdictResult = await this.sarvam.prismVerdict({
      goalTitle: proof.goal.title,
      proofRule: proof.goal.proofRule,
      extractedText: proof.extractedText ?? '',
      followupQuestion: proof.followupQuestion ?? '',
      followupAnswer: answer,
      clef,
      isRetake: false,
      retakeCount: proof.retryCount,
    });
    const score = verdictResult.score;
    const verdict = verdictFromScore(score);
    await this.prisma.proofSubmission.update({
      where: { id: proof.id },
      data: {
        followupAnswer: answer,
        confidence: score,
        prismVerdictJson: { score, reasoning: verdictResult.reasoning },
      },
    });

    if (verdict === 'verified') {
      const result = await this.finalizeVerified(proof, score, verdictResult.reasoning, answer, false);
      return { messages: [result.message], session: result.session };
    }

    if (verdict === 'clarify') {
      const retryUsed =
        proof.retryCount >= 1 ||
        (await this.prisma.proofSubmission.count({
          where: { envelopeId: proof.envelopeId, retryCount: { gte: 1 }, id: { not: proof.id } },
        })) > 0;
      if (!retryUsed) {
        await this.prisma.proofSubmission.update({
          where: { id: proof.id },
          data: { finalStatus: 'CLARIFY' },
        });
        const resultMessage = await this.chat.addAssistantMessage(proof.sessionId, {
          text: 'Almost there. Prism needs one more live check before unlocking.',
          cardType: 'verification_result',
          cardPayload: {
            submissionId: proof.id,
            goalId: proof.goalId,
            envelopeId: proof.envelopeId,
            verdict: 'clarify',
            confidence: score,
            title: 'One live check needed',
            reason: verdictResult.reasoning || 'Borderline confidence. One fresh live photo can settle it.',
            unlockedInr: 0,
            rolledOverInr: 0,
            retryAvailable: true,
            steps: [
              { key: 'dhash', label: 'Image uniqueness', status: 'passed', detail: 'Fresh photo, not a duplicate.' },
              { key: 'clef', label: 'Visual authenticity', status: 'passed', detail: clefDetail(clef) },
              { key: 'document_ai', label: 'Content extraction', status: 'info', detail: 'Extracted content was used for the follow-up.' },
              { key: 'followup', label: 'Live cross-check', status: 'info', detail: 'Answer was partially convincing.' },
              { key: 'prism', label: 'Prism verdict', status: 'info', detail: `Borderline confidence ${score}% (60-84).` },
            ],
          },
        });
        const requestMessage = await this.chat.addAssistantMessage(proof.sessionId, {
          text: 'One fresh live photo will settle it: same scene, holding up two fingers.',
          cardType: 'proof_request',
          cardPayload: {
            submissionId: proof.id,
            goalId: proof.goalId,
            envelopeId: proof.envelopeId,
            mode: 'retake',
            question: 'Take a fresh photo of the same scene while holding up two fingers.',
            instruction: 'Live camera photo only. Old or reused images are rejected.',
            retryAllowed: false,
          },
        });
        return {
          messages: [resultMessage, requestMessage],
          session: await this.vault.getSession(proof.sessionId),
        };
      }
      await this.prisma.proofSubmission.update({
        where: { id: proof.id },
        data: { finalStatus: 'REJECTED', failureReason: 'Borderline confidence with no retries left.' },
      });
      const message = await this.rejectedMessage(
        proof,
        score,
        'Borderline confidence and no retries left today.',
        'Rejected: retry limit reached',
        { clef },
      );
      return { messages: [message], session: await this.vault.getSession(proof.sessionId) };
    }

    await this.prisma.proofSubmission.update({
      where: { id: proof.id },
      data: { finalStatus: 'REJECTED', failureReason: verdictResult.reasoning },
    });
    const message = await this.rejectedMessage(
      proof,
      score,
      'The follow-up answer did not convincingly match the proof content.',
      'Proof rejected',
      { clef },
    );
    return { messages: [message], session: await this.vault.getSession(proof.sessionId) };
  }

  async submitRetake(proofId: string, dto: { imageBase64: string; mimeType?: string }) {
    const proof = await this.requireProof(proofId);
    if (proof.finalStatus !== 'CLARIFY') {
      throw new AppException('INVALID_STATE', 'This proof is not waiting for a retake.');
    }
    if (proof.retryCount >= 1) {
      throw new AppException('INVALID_STATE', 'Retake limit reached for this proof.');
    }
    if (proof.envelope.status !== 'LOCKED') {
      throw new AppException('INVALID_STATE', 'Today\'s envelope is already settled.');
    }
    const buffer = this.decodeImage(dto.imageBase64);
    let dhash: string;
    let jpegDataUri: string;
    try {
      dhash = await computeDhash(buffer);
      jpegDataUri = await toJpegDataUri(buffer);
    } catch {
      throw new AppException('VALIDATION_FAILED', 'Image could not be read. Send a JPEG, PNG, or WebP photo.');
    }
    const hashes = await this.knownHashes(proof.sessionId);
    if (isDuplicateDhash(dhash, hashes)) {
      await this.prisma.proofSubmission.update({
        where: { id: proof.id },
        data: {
          retakeDhash: dhash,
          retryCount: 1,
          finalStatus: 'REJECTED',
          confidence: 0,
          failureReason: 'Retake photo was a duplicate or reused image.',
        },
      });
      const message = await this.rejectedMessage(
        proof,
        0,
        'Retake photo was a duplicate or reused image.',
        'Duplicate retake rejected',
        { dhashPassed: false },
      );
      return { messages: [message], session: await this.vault.getSession(proof.sessionId) };
    }

    const clef = await this.sarvam.clefCheck(
      jpegDataUri,
      `${proof.goal.title}. Proof rule: ${proof.goal.proofRule}. Retake liveness: fresh live photo with two fingers visible.`,
      'retake',
    );
    const previousClef = readClef(proof.clefScoresJson);
    const verdictResult = await this.sarvam.prismVerdict({
      goalTitle: proof.goal.title,
      proofRule: proof.goal.proofRule,
      extractedText: proof.extractedText ?? '',
      followupQuestion: proof.followupQuestion ?? '',
      followupAnswer: proof.followupAnswer ?? '',
      clef: previousClef,
      retakeClef: clef,
      isRetake: true,
      retakeCount: 1,
    });
    const score = verdictResult.score;
    await this.prisma.proofSubmission.update({
      where: { id: proof.id },
      data: {
        retakeDhash: dhash,
        retryCount: 1,
        confidence: score,
        prismVerdictJson: { score, reasoning: verdictResult.reasoning },
      },
    });
    if (finalRetakeVerdict(score) === 'verified') {
      const result = await this.finalizeVerified(
        proof,
        score,
        verdictResult.reasoning,
        proof.followupAnswer ?? '',
        true,
        clef,
      );
      return { messages: [result.message], session: result.session };
    }
    await this.prisma.proofSubmission.update({
      where: { id: proof.id },
      data: { finalStatus: 'REJECTED', failureReason: verdictResult.reasoning },
    });
    const message = await this.rejectedMessage(
      proof,
      score,
      'The live retake did not clear Prism\'s confidence gate (85%).',
      'Retake rejected',
      { clef },
    );
    return { messages: [message], session: await this.vault.getSession(proof.sessionId) };
  }
}
