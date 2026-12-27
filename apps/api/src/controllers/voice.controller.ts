import { Body, Controller, Param, Post } from '@nestjs/common';
import { SpeakDto, TranscribeDto, TranslateDto, TranslateUiDto } from '../api.dto';
import { AppException } from '../common/errors/app.exception';
import { PrismaService } from '../common/prisma.service';
import { decodeBase64Payload } from '../proof/dhash';
import { SarvamService } from '../sarvam/sarvam.service';
import { isSupportedLanguage } from '../sarvam/sarvam.types';

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

@Controller()
export class VoiceController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sarvam: SarvamService,
  ) {}

  @Post('sessions/:id/voice/transcribe')
  async transcribe(@Param('id') sessionId: string, @Body() dto: TranscribeDto) {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppException('SESSION_NOT_FOUND');
    const buffer = decodeBase64Payload(dto.audioBase64);
    if (!buffer.length) throw new AppException('VALIDATION_FAILED', 'Audio is empty.');
    if (buffer.length > MAX_AUDIO_BYTES) {
      throw new AppException('VALIDATION_FAILED', 'Audio is too large. Keep clips under 30 seconds.');
    }
    if (dto.language !== undefined && !isSupportedLanguage(dto.language)) {
      throw new AppException('VALIDATION_FAILED', 'language is not one of the supported languages.');
    }
    const language = dto.language ?? 'unknown';
    const result = await this.sarvam.transcribe(buffer, dto.mimeType?.trim() || 'audio/webm', language);
    return { transcript: result.transcript };
  }

  @Post('voice/speak')
  async speak(@Body() dto: SpeakDto) {
    if (!isSupportedLanguage(dto.language)) {
      throw new AppException('VALIDATION_FAILED', 'language must be one of the supported language codes.');
    }
    return this.sarvam.tts(dto.text, dto.language);
  }

  @Post('translate/ui')
  async translateUi(@Body() dto: TranslateUiDto) {
    if (!isSupportedLanguage(dto.targetLanguage)) {
      throw new AppException('VALIDATION_FAILED', 'targetLanguage is not supported.');
    }
    if (dto.texts.length > 200 || dto.texts.some((text) => typeof text !== 'string' || text.length > 300)) {
      throw new AppException('VALIDATION_FAILED', 'Each UI label must be a string of 300 characters or fewer (max 200 labels).');
    }
    return {
      translations: await this.sarvam.translateUiTexts(dto.texts, dto.targetLanguage),
    };
  }

  @Post('translate')
  async translate(@Body() dto: TranslateDto) {
    if (!isSupportedLanguage(dto.targetLanguage)) {
      throw new AppException('VALIDATION_FAILED', 'targetLanguage is not supported.');
    }
    if (dto.sourceLanguage && !isSupportedLanguage(dto.sourceLanguage)) {
      throw new AppException('VALIDATION_FAILED', 'sourceLanguage is not supported.');
    }
    if (dto.texts.some((text) => typeof text !== 'string' || text.length > 1000)) {
      throw new AppException('VALIDATION_FAILED', 'Each text must be a string of 1000 characters or fewer.');
    }
    return {
      translations: await this.sarvam.translate(dto.texts, dto.targetLanguage, dto.sourceLanguage),
    };
  }
}
