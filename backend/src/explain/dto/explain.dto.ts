import { IsOptional, IsString } from 'class-validator';

export class ExplainAnalysisDto {
  @IsString()
  analysisId: string;

  @IsOptional()
  @IsString()
  strategyName?: string;
}
