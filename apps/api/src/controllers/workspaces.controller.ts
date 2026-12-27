import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ClaimWorkspaceDto } from '../api.dto';
import { WorkspaceService } from '../workspace/workspace.service';

@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspaceService) {}

  @Get()
  list(@Query('ownerId') ownerId?: string) {
    return this.workspaces.listWorkspaces(ownerId ?? '');
  }

  @Post('claim')
  claim(@Body() dto: ClaimWorkspaceDto) {
    return this.workspaces.claimWorkspace(dto.sessionId, dto.ownerId);
  }
}
