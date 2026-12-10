import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class StrategyLegDto {
  @IsIn(['BUY', 'SELL'])
  side: 'BUY' | 'SELL';

  @IsIn(['CE', 'PE'])
  type: 'CE' | 'PE';

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  strike: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'expiry must be YYYY-MM-DD.' })
  expiry: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  lots: number;
}

export class CreateStrategyDto {
  @IsString()
  @MaxLength(80)
  name: string;

  @IsString()
  chainSnapshotId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => StrategyLegDto)
  legs: StrategyLegDto[];
}

export class PresetStrategyDto {
  @IsIn(['Long straddle', 'Bull call spread', 'Iron condor'])
  name: 'Long straddle' | 'Bull call spread' | 'Iron condor';

  @IsString()
  chainSnapshotId: string;

  @IsOptional()
  @IsString()
  expiry?: string;
}

export class AnalyzeStrategyDto {
  @IsString()
  chainSnapshotId: string;

  @IsOptional()
  @IsString()
  strategyId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  strategyName?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-20)
  @Max(100)
  ratePercent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-50)
  @Max(50)
  ivShiftPoints?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(365)
  daysForward?: number;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  persist?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => StrategyLegDto)
  legs: StrategyLegDto[];
}
