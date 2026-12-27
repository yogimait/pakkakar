import { Injectable, Logger } from '@nestjs/common';
import { AppException } from '../common/errors/app.exception';
import { toSessionDto } from '../common/mappers';
import { PrismaService } from '../common/prisma.service';
import { decodeBase64Payload, toJpeg } from '../proof/dhash';
import { SarvamService } from '../sarvam/sarvam.service';
import { isSupportedLanguage } from '../sarvam/sarvam.types';
import { ChatService } from '../chat/chat.service';

const MAX_FILE_BYTES = 15 * 1024 * 1024;

function estimateWavSeconds(buffer: Buffer): number {
  if (buffer.length < 44) return 0;
  const byteRate = buffer.readUInt32LE(28);
  const dataSize = buffer.readUInt32LE(40);
  if (!byteRate) return 0;
  return Math.round((dataSize / byteRate) * 10) / 10;
}

@Injectable()
export class FirstStepService {
  private readonly logger = new Logger(FirstStepService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sarvam: SarvamService,
    private readonly chat: ChatService,
  ) {}

  async create(
    sessionId: string,
    input: { pdfBase64?: string; mimeType?: string; text?: string; goalTitle?: string; language?: string },
  ) {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppException('SESSION_NOT_FOUND');
    const language = input.language === undefined ? session.preferredLanguage : input.language;
    if (!isSupportedLanguage(language)) {
      throw new AppException('VALIDATION_FAILED', 'language is not one of the supported languages.');
    }

    let sourceText: string;
    if (input.pdfBase64?.trim()) {
      const buffer = decodeBase64Payload(input.pdfBase64);
      if (!buffer.length) throw new AppException('VALIDATION_FAILED', 'Uploaded file is empty.');
      if (buffer.length > MAX_FILE_BYTES) throw new AppException('VALIDATION_FAILED', 'File is too large. Keep it under 15 MB.');
      const declaredMime = input.mimeType?.trim().toLowerCase();
      if (declaredMime && !['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(declaredMime)) {
        throw new AppException('VALIDATION_FAILED', 'mimeType must be application/pdf, image/jpeg, image/png, or image/webp.');
      }
      const hasPdfMagic = buffer.subarray(0, 1024).includes(Buffer.from('%PDF-'));
      const isPdf = declaredMime ? declaredMime === 'application/pdf' : hasPdfMagic;
      if (isPdf && !hasPdfMagic) {
        throw new AppException('VALIDATION_FAILED', 'Uploaded file is not a valid PDF.');
      }
      const mimeType = declaredMime || 'application/pdf';
      let parseBuffer = buffer;
      let parseMime = isPdf ? mimeType : 'image/jpeg';
      if (!isPdf) {
        try {
          parseBuffer = await toJpeg(buffer);
        } catch {
          throw new AppException('VALIDATION_FAILED', 'Uploaded file could not be read as a PDF or image.');
        }
      }
      const parsed = await this.sarvam.documentParse(parseBuffer, parseMime, language);
      sourceText = (parsed.text ?? '').trim();
      if (!sourceText) {
        throw new AppException('VALIDATION_FAILED', 'Document AI could not read text from this file. Try a clearer photo or PDF.');
      }
    } else if (input.text?.trim()) {
      sourceText = input.text.trim();
    } else {
      throw new AppException('VALIDATION_FAILED', 'Provide pdfBase64 (PDF/photo) or text for the first-step agent.');
    }

    const goalTitle = input.goalTitle?.trim() || sourceText.replace(/\s+/g, ' ').slice(0, 60) || 'Your task';
    const plan = await this.sarvam.firstStep(sourceText, goalTitle, language);

    let audioUrl: string | null = null;
    let durationSeconds = 0;
    try {
      const tts = await this.sarvam.tts(plan.briefScript, language);
      audioUrl = tts.audioUrl;
      const audio = this.sarvam.readAudio(tts.hash);
      durationSeconds = audio ? estimateWavSeconds(audio) : 0;
    } catch (error) {
      this.logger.warn(`First-step audio generation skipped: ${String(error)}`);
    }

    const message = await this.chat.addAssistantMessage(
      sessionId,
      {
        text: `First-step brief ready for "${goalTitle}". Listen to the brief, then do just step one.`,
        audioUrl,
        cardType: 'first_step',
        cardPayload: {
          goalTitle,
          steps: plan.steps,
          extractedSummary: plan.summary,
          briefScript: plan.briefScript,
          audioUrl,
          durationSeconds,
        },
      },
      { language, localized: false, skipKeys: ['goalTitle', 'steps', 'extractedSummary', 'briefScript'] },
    );
    return { messages: [message], session: toSessionDto(session) };
  }
}
