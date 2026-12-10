import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InjectRepository } from '@nestjs/typeorm';
import { Model, Types } from 'mongoose';
import { Repository } from 'typeorm';
import { ChainsService } from '../chains/chains.service';
import { StrategyLegInput, analyzeStrategy } from '../engine';
import { AnalyzeStrategyDto, CreateStrategyDto, PresetStrategyDto } from './dto/strategy.dto';
import { StrategyLegEntity } from './entities/strategy-leg.entity';
import { StrategyEntity } from './entities/strategy.entity';
import { AnalysisSnapshot, AnalysisSnapshotDocument } from './schemas/analysis-snapshot.schema';

type PresetLegTemplate = {
  side: 'BUY' | 'SELL';
  type: 'CE' | 'PE';
  targetStrike: (spot: number) => number;
  lots: number;
};

const PRESETS: Record<'Long straddle' | 'Bull call spread' | 'Iron condor', PresetLegTemplate[]> = {
  'Long straddle': [
    { side: 'BUY', type: 'CE', targetStrike: (s) => s, lots: 1 },
    { side: 'BUY', type: 'PE', targetStrike: (s) => s, lots: 1 },
  ],
  'Bull call spread': [
    { side: 'BUY', type: 'CE', targetStrike: (s) => s, lots: 1 },
    { side: 'SELL', type: 'CE', targetStrike: (s) => s + 200, lots: 1 },
  ],
  'Iron condor': [
    { side: 'BUY', type: 'PE', targetStrike: (s) => s - 400, lots: 1 },
    { side: 'SELL', type: 'PE', targetStrike: (s) => s - 200, lots: 1 },
    { side: 'SELL', type: 'CE', targetStrike: (s) => s + 200, lots: 1 },
    { side: 'BUY', type: 'CE', targetStrike: (s) => s + 400, lots: 1 },
  ],
};

@Injectable()
export class StrategiesService {
  constructor(
    @InjectRepository(StrategyEntity)
    private readonly strategiesRepo: Repository<StrategyEntity>,
    @InjectRepository(StrategyLegEntity)
    private readonly legsRepo: Repository<StrategyLegEntity>,
    @InjectModel(AnalysisSnapshot.name)
    private readonly analysisModel: Model<AnalysisSnapshotDocument>,
    private readonly chainsService: ChainsService,
  ) {}

  getPresets(): string[] {
    return Object.keys(PRESETS);
  }

  async buildPreset(dto: PresetStrategyDto, userId: string) {
    const template = PRESETS[dto.name];
    if (!template) {
      throw new BadRequestException('Unknown strategy preset.');
    }

    const chain = await this.chainsService.get(dto.chainSnapshotId, userId);
    const expiry = dto.expiry || chain.expiry;
    const usedKeys = new Set<string>();

    const legs = template.map((tpl) => {
      const target = tpl.targetStrike(chain.spot);
      const candidates = chain.contracts
        .filter(
          (c) =>
            c.type === tpl.type &&
            c.expiry === expiry &&
            !usedKeys.has(`${c.type}:${c.strike}`),
        )
        .sort((a, b) => Math.abs(a.strike - target) - Math.abs(b.strike - target));

      const chosen = candidates[0];
      if (!chosen) {
        throw new BadRequestException(
          `The selected chain does not have enough ${tpl.type} contracts for ${dto.name}.`,
        );
      }

      usedKeys.add(`${chosen.type}:${chosen.strike}`);
      return {
        side: tpl.side,
        type: tpl.type,
        strike: chosen.strike,
        expiry: chosen.expiry,
        lots: tpl.lots,
        ltp: chosen.ltp,
      };
    });

    return {
      name: dto.name,
      chainSnapshotId: chain.id,
      legs,
    };
  }

  async create(dto: CreateStrategyDto, userId: string) {
    const chain = await this.chainsService.get(dto.chainSnapshotId, userId);
    const resolvedLegs = this.resolveLegsFromChain(dto.legs, chain.contracts);

    const strategy = this.strategiesRepo.create({
      userId,
      name: dto.name.trim() || 'Untitled Strategy',
      chainSnapshotId: chain.id,
      symbol: chain.symbol,
      legs: resolvedLegs.map((leg, index) =>
        this.legsRepo.create({
          legOrder: index + 1,
          side: leg.side,
          type: leg.type,
          strike: leg.strike,
          expiry: leg.expiry,
          lots: leg.lots,
          ltp: leg.ltp,
        }),
      ),
    });

    const saved = await this.strategiesRepo.save(strategy);
    saved.legs.sort((a, b) => a.legOrder - b.legOrder);
    return saved;
  }

  async list(userId: string) {
    const items = await this.strategiesRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    for (const s of items) {
      s.legs.sort((a, b) => a.legOrder - b.legOrder);
    }
    return items;
  }

  async remove(id: string, userId: string) {
    const result = await this.strategiesRepo.delete({ id, userId });
    if (!result.affected) {
      throw new NotFoundException('Saved strategy not found.');
    }
    return { deleted: true };
  }

  async analyze(dto: AnalyzeStrategyDto, userId: string) {
    const chain = await this.chainsService.get(dto.chainSnapshotId, userId);
    const resolvedLegs = this.resolveLegsFromChain(dto.legs, chain.contracts);

    const ratePercent = dto.ratePercent ?? chain.riskFreeRatePercent;
    const ivShiftPoints = dto.ivShiftPoints ?? 0;
    const daysForward = dto.daysForward ?? 0;

    let result;
    try {
      result = analyzeStrategy({
        legs: resolvedLegs,
        spot: chain.spot,
        lotSize: chain.lotSize,
        ratePercent,
        snapshotTime: chain.snapshotTime,
        ivShiftPoints,
        daysForward,
      });
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }

    const shouldPersist = dto.persist !== false;
    let analysisId: string | null = null;

    if (shouldPersist) {
      const snapshot = await this.analysisModel.create({
        userId,
        chainSnapshotId: chain.id,
        strategyId: dto.strategyId ?? null,
        strategyName: dto.strategyName ?? null,
        ivShiftPoints,
        daysForward,
        result,
        explanation: null,
      });
      analysisId = snapshot._id.toString();
    }

    return {
      analysisId,
      chainSnapshotId: chain.id,
      symbol: chain.symbol,
      expiry: chain.expiry,
      strategyId: dto.strategyId ?? null,
      strategyName: dto.strategyName ?? null,
      ivShiftPoints,
      daysForward,
      ...result,
    };
  }

  async listAnalyses(userId: string) {
    const docs = await this.analysisModel
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(20)
      .exec();
    return docs.map((d) => this.serializeAnalysis(d));
  }

  async getAnalysis(analysisId: string, userId: string) {
    if (!Types.ObjectId.isValid(analysisId)) {
      throw new BadRequestException('Invalid analysis snapshot ID.');
    }
    const doc = await this.analysisModel.findOne({ _id: analysisId, userId }).exec();
    if (!doc) {
      throw new NotFoundException('Analysis snapshot not found.');
    }
    return this.serializeAnalysis(doc);
  }

  async attachExplanation(
    analysisId: string,
    userId: string,
    explanation: { text: string; provider: string; model: string; generatedAt: Date },
  ) {
    if (!Types.ObjectId.isValid(analysisId)) {
      return;
    }
    await this.analysisModel
      .updateOne({ _id: analysisId, userId }, { $set: { explanation } })
      .exec();
  }

  private resolveLegsFromChain(
    legs: AnalyzeStrategyDto['legs'],
    contracts: Array<{
      strike: number;
      type: 'CE' | 'PE';
      expiry: string;
      ltp: number;
    }>,
  ): StrategyLegInput[] {
    return legs.map((leg) => {
      const match = contracts.find(
        (c) => c.strike === leg.strike && c.type === leg.type && c.expiry === leg.expiry,
      );
      if (!match) {
        throw new BadRequestException(
          `Contract ${leg.type} ${leg.strike} (${leg.expiry}) was not found in the selected option chain.`,
        );
      }
      return {
        side: leg.side,
        type: leg.type,
        strike: match.strike,
        expiry: match.expiry,
        lots: leg.lots,
        ltp: match.ltp,
      };
    });
  }

  private serializeAnalysis(doc: AnalysisSnapshotDocument) {
    return {
      analysisId: doc._id.toString(),
      chainSnapshotId: doc.chainSnapshotId,
      strategyId: doc.strategyId,
      strategyName: doc.strategyName,
      ivShiftPoints: doc.ivShiftPoints,
      daysForward: doc.daysForward,
      explanation: doc.explanation,
      createdAt: doc.createdAt,
      ...doc.result,
    };
  }
}
