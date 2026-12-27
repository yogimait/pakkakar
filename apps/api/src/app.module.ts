import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { join } from 'node:path';
import { ChatService } from './chat/chat.service';
import { LocalizationService } from './common/localization.service';
import { PrismaService } from './common/prisma.service';
import { MediaController } from './controllers/media.controller';
import { ProofController } from './controllers/proof.controller';
import { SessionsController } from './controllers/sessions.controller';
import { VoiceController } from './controllers/voice.controller';
import { WorkspacesController } from './controllers/workspaces.controller';
import { FirstStepService } from './firststep/firststep.service';
import { HealthController } from './health.controller';
import { ProofService } from './proof/proof.service';
import { SarvamService } from './sarvam/sarvam.service';
import { VaultService } from './vault/vault.service';
import { WorkspaceService } from './workspace/workspace.service';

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
    WorkspacesController,
    ProofController,
    VoiceController,
    MediaController,
  ],
  providers: [
    PrismaService,
    SarvamService,
    LocalizationService,
    VaultService,
    ChatService,
    FirstStepService,
    ProofService,
    WorkspaceService,
  ],
})
export class AppModule {}
