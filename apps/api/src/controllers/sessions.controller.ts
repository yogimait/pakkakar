import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  ChatDto,
  CreateGoalDto,
  CreateSessionDto,
  DownscaleAcceptDto,
  FirstStepDto,
  RecalibrateDto,
  UpdateLanguageDto,
} from '../api.dto';
import { ChatService } from '../chat/chat.service';
import { FirstStepService } from '../firststep/firststep.service';
import { VaultService } from '../vault/vault.service';
import { WorkspaceService } from '../workspace/workspace.service';

@Controller('sessions')
export class SessionsController {
  constructor(
    private readonly vault: VaultService,
    private readonly chat: ChatService,
    private readonly firstStep: FirstStepService,
    private readonly workspaces: WorkspaceService,
  ) {}

  @Post()
  create(@Body() dto: CreateSessionDto) {
    return this.vault.createSession({
      name: dto.name,
      preferredLanguage: dto.preferredLanguage,
      ownerId: dto.ownerId,
    });
  }

  @Get(':id')
  getOne(@Param('id') id: string) {
    return this.vault.getSession(id);
  }

  @Get(':id/state')
  getState(@Param('id') id: string) {
    return this.chat.getState(id);
  }

  @Post(':id/chat')
  sendMessage(@Param('id') id: string, @Body() dto: ChatDto) {
    return this.chat.chat(id, dto.text);
  }

  @Post(':id/language')
  updateLanguage(@Param('id') id: string, @Body() dto: UpdateLanguageDto) {
    return this.chat.updateLanguage(id, dto.preferredLanguage);
  }

  @Post(':id/goals')
  createGoal(@Param('id') id: string, @Body() dto: CreateGoalDto) {
    return this.vault.createGoal(id, { ...dto });
  }

  @Get(':id/vault')
  getVault(@Param('id') id: string) {
    return this.vault.getVault(id);
  }

  @Post(':id/downscale/accept')
  downscaleAccept(@Param('id') id: string, @Body() dto: DownscaleAcceptDto) {
    return this.chat.acceptDownscale(id, dto.envelopeId, dto.accept);
  }

  @Post(':id/recalibrate')
  recalibrate(@Param('id') id: string, @Body() dto: RecalibrateDto) {
    return this.chat.recalibrate(id, dto);
  }

  @Post(':id/first-step')
  firstStepEndpoint(@Param('id') id: string, @Body() dto: FirstStepDto) {
    return this.firstStep.create(id, dto);
  }

  @Get(':id/progress')
  progress(@Param('id') id: string, @Query('q') q?: string) {
    return this.chat.progress(id, q);
  }

  @Get(':id/checklist')
  checklist(@Param('id') id: string) {
    return this.workspaces.ensureTodayChecklist(id);
  }
}
