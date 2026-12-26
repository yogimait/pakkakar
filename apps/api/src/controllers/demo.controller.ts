import { Controller, Get, Param, Post } from '@nestjs/common';
import { DemoService } from '../demo/demo.service';

@Controller('demo')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Get('presets')
  presets() {
    return this.demo.listPresets();
  }

  @Post('presets/:key')
  runPreset(@Param('key') key: string) {
    return this.demo.runPreset(key);
  }
}
