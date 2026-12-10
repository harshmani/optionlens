import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type OptionChainDocument = HydratedDocument<OptionChainSnapshot>;

@Schema({ _id: false })
export class ChainContractItem {
  @Prop({ required: true })
  symbol: string;

  @Prop({ required: true })
  expiry: string;

  @Prop({ required: true })
  strike: number;

  @Prop({ required: true, enum: ['CE', 'PE'] })
  type: 'CE' | 'PE';

  @Prop({ required: true })
  ltp: number;

  @Prop({ required: true })
  bid: number;

  @Prop({ required: true })
  ask: number;

  @Prop({ required: true })
  oi: number;

  @Prop({ required: true, enum: ['OK', 'UNAVAILABLE'] })
  ivStatus: 'OK' | 'UNAVAILABLE';

  @Prop({ type: Number, default: null })
  iv: number | null;

  @Prop({ type: String, default: null })
  ivReason: string | null;
}

const ChainContractItemSchema = SchemaFactory.createForClass(ChainContractItem);

@Schema({ collection: 'option_chain_snapshots', timestamps: true })
export class OptionChainSnapshot {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true })
  symbol: string;

  @Prop({ required: true })
  expiry: string;

  @Prop({ required: true })
  spot: number;

  @Prop({ required: true })
  lotSize: number;

  @Prop({ required: true })
  riskFreeRatePercent: number;

  @Prop({ required: true })
  snapshotTime: string;

  @Prop({ type: [ChainContractItemSchema], required: true })
  contracts: ChainContractItem[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const OptionChainSnapshotSchema = SchemaFactory.createForClass(OptionChainSnapshot);
