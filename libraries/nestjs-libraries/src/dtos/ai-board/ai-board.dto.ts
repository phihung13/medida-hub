import { IsArray, IsIn, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';

export class AiProjectDto {
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsOptional() @IsString() @MaxLength(60) status?: string;
  @IsOptional() @IsString() @MaxLength(500) domain?: string;
  @IsOptional() @IsString() @MaxLength(4000) prd?: string;
  @IsOptional() @IsString() @MaxLength(100) pic?: string;
  @IsOptional() @IsString() @MaxLength(1000) members?: string;
  @IsOptional() @IsString() @MaxLength(500) value?: string;
  @IsOptional() @IsString() @MaxLength(10) startDate?: string;
  @IsOptional() @IsString() @MaxLength(20) durationWeeks?: string;
  @IsOptional() @IsString() @MaxLength(6) durationDays?: string;
  @IsOptional() @IsString() @MaxLength(10) requiredDate?: string;
  @IsOptional() @IsString() @MaxLength(5000) notes?: string;
}

export class AiBoardConfigDto {
  @IsArray() stages: Record<string, any>[];
  @IsNumber() limit: number;
  @IsIn(['nguoi', 'team']) limitScope: string;
}

export class AiCommentDto {
  @IsString() @MaxLength(5000) content: string;
}
