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
} from '../vault/ledger.logic';
import { ChatService } from '../chat/chat.service';
import { WorkspaceService } from '../workspace/workspace.service';
import { computeDhash, decodeBase64Payload, toJpeg } from './dhash';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const STAGE1_MIN_RELEVANCE = 0.45;
const STAGE1_MIN_AUTHENTICITY = 0.45;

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
    private readonly workspaces: WorkspaceService,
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

  /** Accepted downscale changes the task under verification to the persisted mini-goal. */
  private taskFor(proof: Pick<ProofWithRelations, 'goal' | 'envelope'>): string {
    return proof.envelope.downscaleAccepted && proof.envelope.miniGoal
      ? proof.envelope.miniGoal
      : proof.goal.title;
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

  private assertSupportedImageMime(mimeType?: string): void {
    const normalized = mimeType?.trim().toLowerCase();
    if (normalized && !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(normalized)) {
      throw new AppException('VALIDATION_FAILED', 'mimeType must be image/jpeg, image/png, or image/webp for a proof photo.');
    }
  }

  async submitProof(goalId: string, dto: { imageBase64: string; mimeType?: string }) {
    this.assertSupportedImageMime(dto.mimeType);
    const buffer = this.decodeImage(dto.imageBase64);
    let dhash: string;
    let jpegBuffer: Buffer;
    let jpegDataUri: string;
    try {
      dhash = await computeDhash(buffer);
      jpegBuffer = await toJpeg(buffer);
      jpegDataUri = `data:image/jpeg;base64,${jpegBuffer.toString('base64')}`;
    } catch {
      throw new AppException('VALIDATION_FAILED', 'Image could not be read. Send a JPEG, PNG, or WebP photo.');
    }
    const target = await this.vault.getTodayLockedEnvelope(goalId);
    if (!target) {
      throw new AppException('INVALID_STATE', 'Today\'s envelope for this goal is already settled or has no funds.');
    }
    const { envelope, goalTitle, proofRule, session } = target;
    const effectiveTask = envelope.downscaleAccepted && envelope.miniGoal ? envelope.miniGoal : goalTitle;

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
      this.sarvam.clefCheck(jpegDataUri, `${effectiveTask}. Proof rule: ${proofRule}`, 'proof'),
      // Document AI receives normalized JPEG bytes (never WebP) with a matching filename extension.
      this.sarvam.documentParse(jpegBuffer, 'image/jpeg', language),
    ]);
    const extractedText = (parsed.text ?? '').trim();
    const stage1Passed = clef.relevance >= STAGE1_MIN_RELEVANCE && clef.authenticity >= STAGE1_MIN_AUTHENTICITY;
    if (!stage1Passed) {
      const lowScore = Math.round(Math.min(clef.relevance, clef.authenticity) * 100);
      const reason = 'Stage 1 rejected: this photo does not clearly match today\'s task or does not look like a fresh camera photo.';
      const proof = await this.prisma.proofSubmission.create({
        data: {
          sessionId: session.id,
          goalId,
          envelopeId: envelope.id,
          imageDhash: dhash,
          extractedText,
          clefScoresJson: { relevance: clef.relevance, authenticity: clef.authenticity },
          finalStatus: 'REJECTED',
          confidence: lowScore,
          failureReason: reason,
        },
      });
      const message = await this.chat.addAssistantMessage(session.id, {
        text: `Not verified: ${reason}`,
        cardType: 'verification_result',
        cardPayload: {
          submissionId: proof.id,
          goalId,
          envelopeId: envelope.id,
          verdict: 'rejected',
          confidence: lowScore,
          title: 'Stage 1 rejected: wrong or fake photo',
          reason,
          unlockedInr: 0,
          rolledOverInr: 0,
          retryAvailable: false,
          steps: [
            { key: 'dhash', label: 'Image uniqueness', status: 'passed', detail: 'Fresh photo, not a duplicate.' },
            { key: 'clef', label: 'Stage 1 visual triage', status: 'failed', detail: clefDetail(clef) },
            { key: 'document_ai', label: 'Content extraction', status: extractedText ? 'info' : 'skipped', detail: extractedText ? `Read ${extractedText.length} characters.` : 'No readable text.' },
            { key: 'followup', label: 'Live cross-check', status: 'skipped', detail: 'Stopped at Stage 1 triage.' },
            { key: 'prism', label: 'Prism verdict', status: 'skipped', detail: 'Stopped at Stage 1 triage.' },
          ],
        },
      });
      return { messages: [message], session: await this.vault.getSession(session.id) };
    }
    const question = await this.sarvam.generateFollowup(extractedText, effectiveTask, language, proofRule);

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
    try {
      await this.workspaces.markTodayChecklist(session.id, 'VERIFYING');
    } catch {
      // Checklist state is best-effort; proof remains authoritative.
    }
    const message = await this.chat.addAssistantMessage(
      session.id,
      {
        text: `Stage 1 passed for "${goalTitle}". One quick question before I unlock today's reward.`,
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
      },
      { language, localized: false, skipKeys: ['question', 'goalTitle'] },
    );
    return { messages: [message], session: await this.vault.getSession(session.id) };
  }

  private async finalizeVerified(
    proof: ProofWithRelations,
    score: number,
    reasoning: string,
    answer: string,
    isRetake: boolean,
    retakeClef: ClefResult | undefined,
    expectedStatus: 'PENDING' | 'CLARIFY' | 'HELD',
  ) {
    const alreadyHasCard = await this.prisma.progressCard.findUnique({ where: { proofId: proof.id } });
    const { session, unlockedInr, rolledOverInr } = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.proofSubmission.updateMany({
        where: { id: proof.id, finalStatus: expectedStatus },
        data: {
          finalStatus: 'VERIFIED',
          confidence: score,
          prismVerdictJson: { score, reasoning },
          failureReason: null,
        },
      });
      if (claim.count !== 1) {
        throw new AppException('INVALID_STATE', 'This proof was already processed.');
      }
      const result = await this.vault.unlockForVerifiedProof(tx, proof.sessionId, proof.envelopeId);
      if (!alreadyHasCard) {
        const cardText = (proof.extractedText ?? '').trim() || answer.trim() || 'Verified proof';
        const cardTitle = `${this.taskFor(proof)} — ${istDateKey()}`;
        await tx.progressCard.create({
          data: {
            sessionId: proof.sessionId,
            goalId: proof.goalId,
            proofId: proof.id,
            title: cardTitle,
            sourceTitle: cardTitle,
            sourceLanguage: proof.session.preferredLanguage,
            extractedText: cardText.slice(0, 4000),
            language: proof.session.preferredLanguage,
          },
        });
      }
      return result;
    });
    try {
      await this.workspaces.markTodayChecklist(proof.sessionId, 'VERIFIED');
    } catch {
      // Checklist update is best-effort; ledger settlement is authoritative.
    }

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
    const task = this.taskFor(proof);
    const verdictResult = await this.sarvam.prismVerdict({
      goalTitle: task,
      proofRule: proof.goal.proofRule,
      extractedText: proof.extractedText ?? '',
      followupQuestion: proof.followupQuestion ?? '',
      followupAnswer: answer,
      clef,
      isRetake: false,
      retakeCount: proof.retryCount,
    });
    const score = verdictResult.score;
    const claimed = await this.prisma.proofSubmission.updateMany({
      where: { id: proof.id, finalStatus: 'PENDING' },
      data: {
        followupAnswer: answer,
        confidence: score,
        prismVerdictJson: { score, reasoning: verdictResult.reasoning },
      },
    });
    if (claimed.count !== 1) {
      throw new AppException('INVALID_STATE', 'This proof is already being processed.');
    }

    if (score >= 80) {
      const result = await this.finalizeVerified(proof, score, verdictResult.reasoning, answer, false, undefined, 'PENDING');
      return { messages: [result.message], session: result.session };
    }

    // Below 80: hold reward (no money moves). Offer one fresh live retake while the day cutoff remains.
    const otherRetry = await this.prisma.proofSubmission.count({
      where: {
        envelopeId: proof.envelopeId,
        id: { not: proof.id },
        OR: [{ finalStatus: { in: ['CLARIFY', 'HELD'] } }, { retryCount: { gte: 1 } }],
      },
    });
    const retryAvailable = proof.retryCount < 1 && otherRetry === 0;
    const heldProof = await this.prisma.proofSubmission.updateMany({
      where: { id: proof.id, finalStatus: 'PENDING' },
      data: {
        finalStatus: 'HELD',
        confidence: score,
        prismVerdictJson: { score, reasoning: verdictResult.reasoning },
        failureReason: verdictResult.reasoning,
      },
    });
    if (heldProof.count !== 1) {
      throw new AppException('INVALID_STATE', 'This proof was already processed.');
    }
    try {
      await this.workspaces.markTodayChecklist(proof.sessionId, 'HELD');
    } catch {
      // Checklist update is best-effort.
    }
    const resultMessage = await this.chat.addAssistantMessage(proof.sessionId, {
      text: `Reward held. Confidence ${score}% is below the 80% unlock gate.`,
      cardType: 'verification_result',
      cardPayload: {
        submissionId: proof.id,
        goalId: proof.goalId,
        envelopeId: proof.envelopeId,
        verdict: 'held',
        confidence: score,
        title: 'Reward held',
        reason: verdictResult.reasoning || 'Prism confidence is below 80%. Send a fresh proof before the timer ends.',
        unlockedInr: 0,
        rolledOverInr: 0,
        retryAvailable,
        steps: [
          { key: 'dhash', label: 'Image uniqueness', status: 'passed', detail: 'Fresh photo, not a duplicate.' },
          { key: 'clef', label: 'Stage 1 visual triage', status: 'passed', detail: clefDetail(clef) },
          { key: 'document_ai', label: 'Content extraction', status: 'info', detail: 'Extracted content was used for the follow-up.' },
          { key: 'followup', label: 'Live cross-check', status: 'failed', detail: 'Answer did not clear the gate.' },
          { key: 'prism', label: 'Prism verdict', status: 'failed', detail: `Calibrated confidence ${score}% (below 80%).` },
        ],
      },
    });
    if (!retryAvailable) {
      return { messages: [resultMessage], session: await this.vault.getSession(proof.sessionId) };
    }
    const requestMessage = await this.chat.addAssistantMessage(proof.sessionId, {
      text: 'One fresh live photo can still settle it: same scene, holding up two fingers.',
      cardType: 'proof_request',
      cardPayload: {
        submissionId: proof.id,
        goalId: proof.goalId,
        envelopeId: proof.envelopeId,
        mode: 'retake',
        question: 'Take a fresh photo of the same scene while holding up two fingers.',
        instruction: 'Live camera photo only. Old or reused images are rejected.',
        retryAllowed: true,
      },
    });
    return {
      messages: [resultMessage, requestMessage],
      session: await this.vault.getSession(proof.sessionId),
    };
  }

  async submitRetake(proofId: string, dto: { imageBase64: string; mimeType?: string }) {
    this.assertSupportedImageMime(dto.mimeType);
    const proof = await this.requireProof(proofId);
    if (proof.finalStatus !== 'CLARIFY' && proof.finalStatus !== 'HELD') {
      throw new AppException('INVALID_STATE', 'This proof is not waiting for a retake.');
    }
    if (proof.retryCount >= 1) {
      throw new AppException('INVALID_STATE', 'Retake limit reached for this proof.');
    }
    if (proof.envelope.status !== 'LOCKED') {
      throw new AppException('INVALID_STATE', 'Today\'s envelope is already settled.');
    }
    const otherRetake = await this.prisma.proofSubmission.count({
      where: {
        envelopeId: proof.envelopeId,
        id: { not: proof.id },
        OR: [
          { retryCount: { gte: 1 } },
          // Only the earliest held proof keeps the single envelope retake offer.
          { finalStatus: { in: ['CLARIFY', 'HELD'] }, createdAt: { lt: proof.createdAt } },
        ],
      },
    });
    if (otherRetake > 0) {
      throw new AppException('INVALID_STATE', 'A retake was already offered or used for today\'s envelope.');
    }
    const buffer = this.decodeImage(dto.imageBase64);
    let dhash: string;
    let jpegDataUri: string;
    try {
      dhash = await computeDhash(buffer);
      const jpeg = await toJpeg(buffer);
      jpegDataUri = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
    } catch {
      throw new AppException('VALIDATION_FAILED', 'Image could not be read. Send a JPEG, PNG, or WebP photo.');
    }
    // Claim the single envelope retry slot and proof retry counter in one transaction.
    await this.prisma.$transaction(async (tx) => {
      const envelopeClaim = await tx.dailyEnvelope.updateMany({
        where: { id: proof.envelopeId, retakeClaimedByProofId: null },
        data: { retakeClaimedByProofId: proof.id },
      });
      if (envelopeClaim.count !== 1) {
        throw new AppException('INVALID_STATE', 'A retake was already used for today\'s envelope.');
      }
      const claim = await tx.proofSubmission.updateMany({
        where: { id: proof.id, finalStatus: { in: ['CLARIFY', 'HELD'] }, retryCount: 0 },
        data: { retryCount: 1 },
      });
      if (claim.count !== 1) {
        throw new AppException('INVALID_STATE', 'Retake is not available for this proof.');
      }
    });
    let settled = false;
    try {
      const hashes = await this.knownHashes(proof.sessionId);
      if (isDuplicateDhash(dhash, hashes)) {
        const duplicate = await this.prisma.proofSubmission.updateMany({
          where: { id: proof.id, finalStatus: { in: ['CLARIFY', 'HELD'] }, retryCount: 1 },
          data: {
            retakeDhash: dhash,
            finalStatus: 'REJECTED',
            confidence: 0,
            failureReason: 'Retake photo was a duplicate or reused image.',
          },
        });
        if (duplicate.count !== 1) {
          throw new AppException('INVALID_STATE', 'This proof was already processed.');
        }
        settled = true;
        const message = await this.rejectedMessage(
          proof,
          0,
          'Retake photo was a duplicate or reused image.',
          'Duplicate retake rejected',
          { dhashPassed: false },
        );
        return { messages: [message], session: await this.vault.getSession(proof.sessionId) };
      }

      const task = this.taskFor(proof);
      const clef = await this.sarvam.clefCheck(
        jpegDataUri,
        `${task}. Proof rule: ${proof.goal.proofRule}. Retake liveness: fresh live photo with two fingers visible.`,
        'retake',
      );
      if (clef.relevance < 0.7 || clef.authenticity < 0.7) {
        const lowScore = Math.round(Math.min(clef.relevance, clef.authenticity) * 100);
        const rejected = await this.prisma.proofSubmission.updateMany({
          where: { id: proof.id, finalStatus: { in: ['CLARIFY', 'HELD'] }, retryCount: 1 },
          data: {
            retakeDhash: dhash,
            finalStatus: 'REJECTED',
            confidence: lowScore,
            prismVerdictJson: { score: lowScore, reasoning: 'Retake visual liveness check failed.' },
            failureReason: 'Retake visual check failed.',
          },
        });
        if (rejected.count !== 1) {
          throw new AppException('INVALID_STATE', 'This proof was already processed.');
        }
        settled = true;
        const message = await this.rejectedMessage(
          proof,
          lowScore,
          'The fresh retake photo did not pass the visual liveness check.',
          'Retake rejected',
          { clef },
        );
        return { messages: [message], session: await this.vault.getSession(proof.sessionId) };
      }

      const previousClef = readClef(proof.clefScoresJson);
      const verdictResult = await this.sarvam.prismVerdict({
        goalTitle: task,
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
      await this.prisma.proofSubmission.updateMany({
        where: { id: proof.id, finalStatus: { in: ['CLARIFY', 'HELD'] }, retryCount: 1 },
        data: {
          retakeDhash: dhash,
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
          proof.finalStatus as 'CLARIFY' | 'HELD',
        );
        settled = true;
        return { messages: [result.message], session: result.session };
      }
      const rejected = await this.prisma.proofSubmission.updateMany({
        where: { id: proof.id, finalStatus: { in: ['CLARIFY', 'HELD'] }, retryCount: 1 },
        data: { finalStatus: 'REJECTED', failureReason: verdictResult.reasoning },
      });
      if (rejected.count !== 1) {
        throw new AppException('INVALID_STATE', 'This proof was already processed.');
      }
      settled = true;
      const message = await this.rejectedMessage(
        proof,
        score,
        'The live retake did not clear Prism\'s confidence gate (80%).',
        'Retake rejected',
        { clef },
      );
      return { messages: [message], session: await this.vault.getSession(proof.sessionId) };
    } finally {
      if (!settled) {
        // Release the retry slot if an upstream failure prevented a final verdict.
        await this.prisma
          .$transaction(async (tx) => {
            await tx.proofSubmission.updateMany({
              where: { id: proof.id, finalStatus: { in: ['CLARIFY', 'HELD'] }, retryCount: 1 },
              data: { retryCount: 0 },
            });
            await tx.dailyEnvelope.updateMany({
              where: { id: proof.envelopeId, retakeClaimedByProofId: proof.id },
              data: { retakeClaimedByProofId: null },
            });
          })
          .catch(() => undefined);
      }
    }
  }
}
