import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { StrategyAnalysisResult } from '../../engine';

export type AnalysisSnapshotDocument = HydratedDocument<AnalysisSnapshot>;

@Schema({ _id: false })
export class ExplanationRecord {
  @Prop({ required: true })
  text: string;

  @Prop({ required: true })
  provider: string;

  @Prop({ required: true })
  model: string;

  @Prop({ required: true })
  generatedAt: Date;
}

const ExplanationRecordSchema = SchemaFactory.createForClass(ExplanationRecord);

@Schema({ collection: 'analysis_snapshots', timestamps: true })
export class AnalysisSnapshot {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, index: true })
  chainSnapshotId: string;

  @Prop({ type: String, default: null })
  strategyId: string | null;

  @Prop({ type: String, default: null })
  strategyName: string | null;

  @Prop({ required: true, default: 0 })
  ivShiftPoints: number;

  @Prop({ required: true, default: 0 })
  daysForward: number;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  result: StrategyAnalysisResult;

  @Prop({ type: ExplanationRecordSchema, default: null })
  explanation: ExplanationRecord | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const AnalysisSnapshotSchema = SchemaFactory.createForClass(AnalysisSnapshot);
