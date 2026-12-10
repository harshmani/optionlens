import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class UploadChainDto {
  @Type(() => Number)
  @IsNumber({}, { message: 'Spot price must be a number.' })
  @Min(0.01, { message: 'Spot price must be greater than zero.' })
  spot: number;

  @Type(() => Number)
  @IsInt({ message: 'Lot size must be a whole number.' })
  @Min(1, { message: 'Lot size must be at least 1.' })
  lotSize: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Risk-free rate must be a number.' })
  @Min(-20, { message: 'Risk-free rate cannot be below -20%.' })
  @Max(100, { message: 'Risk-free rate cannot exceed 100%.' })
  ratePercent?: number;

  @IsString()
  snapshotTime: string;
}
