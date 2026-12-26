import { Controller, Get, Param, Res } from '@nestjs/common';
import { Response } from 'express';
import { AppException } from '../common/errors/app.exception';
import { SarvamService } from '../sarvam/sarvam.service';

@Controller('media')
export class MediaController {
  constructor(private readonly sarvam: SarvamService) {}

  @Get('audio/:hash')
  getAudio(@Param('hash') hash: string, @Res() res: Response): void {
    const buffer = this.sarvam.readAudio(hash);
    if (!buffer) throw new AppException('NOT_FOUND', 'That audio clip does not exist.');
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buffer);
  }
}
