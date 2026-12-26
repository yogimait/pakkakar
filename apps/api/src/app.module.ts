import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { join } from 'node:path';
import { ChatService } from './chat/chat.service';
import { PrismaService } from './common/prisma.service';
import { DemoController } from './controllers/demo.controller';
import { MediaController } from './controllers/media.controller';
import { ProofController } from './controllers/proof.controller';
import { SessionsController } from './controllers/sessions.controller';
import { VoiceController } from './controllers/voice.controller';
import { DemoService } from './demo/demo.service';
import { FirstStepService } from './firststep/firststep.service';
import { HealthController } from './health.controller';
import { ProofService } from './proof/proof.service';
import { SarvamService } from './sarvam/sarvam.service';
import { VaultService } from './vault/vault.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        join(process.cwd(), '.env'),
        join(process.cwd(), '..', '..', '.env'),
        join(__dirname, '..', '..', '..', '.env'),
      ],
    }),
    ScheduleModule.forRoot(),
  ],
  controllers: [
    HealthController,
    SessionsController,
    ProofController,
    VoiceController,
    DemoController,
    MediaController,
  ],
  providers: [
    PrismaService,
    SarvamService,
    VaultService,
    ChatService,
    FirstStepService,
    ProofService,
    DemoService,
  ],
})
export class AppModule {}
