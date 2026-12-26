import { Controller, Get } from '@nestjs/common';
import { istIso } from './common/ist';
import { SarvamService } from './sarvam/sarvam.service';

@Controller('health')
export class HealthController {
  constructor(private readonly sarvam: SarvamService) {}

  @Get()
  health() {
    return {
      status: 'ok',
      sarvamProvider: this.sarvam.providerLabel(),
      timeIst: istIso(),
    };
  }
}
