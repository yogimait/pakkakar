import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  preferredLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  ownerId?: string;
}

export class ClaimWorkspaceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  sessionId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  ownerId: string;
}

export class UpdateLanguageDto {
  @IsString()
  @IsNotEmpty()
  preferredLanguage: string;
}

export class ChatDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  text: string;
}

export class CreateGoalDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  proofRule?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  language?: string;
}

export class ProofDto {
  @IsString()
  @IsNotEmpty()
  imageBase64: string;

  @IsOptional()
  @IsString()
  mimeType?: string;
}

export class FollowupDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  answerText?: string;

  @IsOptional()
  @IsString()
  audioBase64?: string;

  @IsOptional()
  @IsString()
  mimeType?: string;
}

export class RetakeDto {
  @IsString()
  @IsNotEmpty()
  imageBase64: string;

  @IsOptional()
  @IsString()
  mimeType?: string;
}

export class DownscaleAcceptDto {
  @IsString()
  @IsNotEmpty()
  envelopeId: string;

  @IsBoolean()
  accept: boolean;
}

export class RecalibrateDto {
  @IsIn(['shrink_goal', 'update_diagnosis', 'keep_going'])
  action: 'shrink_goal' | 'update_diagnosis' | 'keep_going';

  @IsOptional()
  @IsString()
  procrastinationType?: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(200)
  newDailyBudgetInr?: number;
}

export class FirstStepDto {
  @IsOptional()
  @IsString()
  pdfBase64?: string;

  @IsOptional()
  @IsString()
  mimeType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  text?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  goalTitle?: string;

  @IsOptional()
  @IsString()
  language?: string;
}

export class TranscribeDto {
  @IsString()
  @IsNotEmpty()
  audioBase64: string;

  @IsOptional()
  @IsString()
  mimeType?: string;

  @IsOptional()
  @IsString()
  language?: string;
}

export class SpeakDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2500)
  text: string;

  @IsString()
  @IsNotEmpty()
  language: string;
}

export class TranslateUiDto {
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  texts: string[];

  @IsString()
  @IsNotEmpty()
  targetLanguage: string;
}

export class TranslateDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  texts: string[];

  @IsString()
  @IsNotEmpty()
  targetLanguage: string;

  @IsOptional()
  @IsString()
  sourceLanguage?: string;
}
