import { Body, Controller, Param, Post } from '@nestjs/common';
import { FollowupDto, ProofDto, RetakeDto } from '../api.dto';
import { ProofService } from '../proof/proof.service';

@Controller()
export class ProofController {
  constructor(private readonly proof: ProofService) {}

  @Post('goals/:goalId/proofs')
  submitProof(@Param('goalId') goalId: string, @Body() dto: ProofDto) {
    return this.proof.submitProof(goalId, dto);
  }

  @Post('proofs/:id/followup')
  submitFollowup(@Param('id') id: string, @Body() dto: FollowupDto) {
    return this.proof.submitFollowup(id, dto);
  }

  @Post('proofs/:id/retake')
  submitRetake(@Param('id') id: string, @Body() dto: RetakeDto) {
    return this.proof.submitRetake(id, dto);
  }
}
