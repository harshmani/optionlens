import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InjectRepository } from '@nestjs/typeorm';
import { Model } from 'mongoose';
import { Repository } from 'typeorm';
import { DEMO_USER_EMAIL } from './auth/auth.service';
import { UserEntity } from './auth/entities/user.entity';
import { OptionChainDocument, OptionChainSnapshot } from './chains/schemas/option-chain.schema';
import { ContractQuote, roundTo, solveImpliedVolatility, timeToExpiryYears } from './engine';

const DEMO_SNAPSHOT_TIME = '2026-12-08T10:00';
const DEMO_EXPIRY = '2026-12-31';
const DEMO_SPOT = 24800;
const DEMO_LOT_SIZE = 75;
const DEMO_RATE_PERCENT = 6.5;

const DEMO_CONTRACTS_RAW: Array<Omit<ContractQuote, 'ivStatus' | 'iv' | 'ivReason'>> = [
  { symbol: 'NIFTY', expiry: DEMO_EXPIRY, strike: 24400, type: 'CE', ltp: 615, bid: 612, ask: 618, oi: 152340 },
  { symbol: 'NIFTY', expiry: DEMO_EXPIRY, strike: 24400, type: 'PE', ltp: 145, bid: 143, ask: 147, oi: 287110 },
  { symbol: 'NIFTY', expiry: DEMO_EXPIRY, strike: 24600, type: 'CE', ltp: 465, bid: 462, ask: 468, oi: 134880 },
  { symbol: 'NIFTY', expiry: DEMO_EXPIRY, strike: 24600, type: 'PE', ltp: 192, bid: 190, ask: 194, oi: 201455 },
  { symbol: 'NIFTY', expiry: DEMO_EXPIRY, strike: 24800, type: 'CE', ltp: 335, bid: 333, ask: 337, oi: 466215 },
  { symbol: 'NIFTY', expiry: DEMO_EXPIRY, strike: 24800, type: 'PE', ltp: 256, bid: 254, ask: 258, oi: 492833 },
  { symbol: 'NIFTY', expiry: DEMO_EXPIRY, strike: 25000, type: 'CE', ltp: 228, bid: 226, ask: 230, oi: 308120 },
  { symbol: 'NIFTY', expiry: DEMO_EXPIRY, strike: 25000, type: 'PE', ltp: 342, bid: 340, ask: 344, oi: 128909 },
  { symbol: 'NIFTY', expiry: DEMO_EXPIRY, strike: 25200, type: 'CE', ltp: 145, bid: 143, ask: 147, oi: 271842 },
  { symbol: 'NIFTY', expiry: DEMO_EXPIRY, strike: 25200, type: 'PE', ltp: 452, bid: 449, ask: 455, oi: 102345 },
];

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(UserEntity) private readonly usersRepo: Repository<UserEntity>,
    @InjectModel(OptionChainSnapshot.name)
    private readonly chainModel: Model<OptionChainDocument>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const demoUser = await this.usersRepo.findOne({ where: { email: DEMO_USER_EMAIL } });
      if (!demoUser) return;

      const existingCount = await this.chainModel.countDocuments({ userId: demoUser.id }).exec();
      if (existingCount > 0) return;

      const T = timeToExpiryYears(DEMO_SNAPSHOT_TIME, DEMO_EXPIRY);
      const rate = DEMO_RATE_PERCENT / 100;

      const contracts = DEMO_CONTRACTS_RAW.map((row) => {
        const ivRes = solveImpliedVolatility(row.type, row.ltp, DEMO_SPOT, row.strike, T, rate);
        return {
          ...row,
          ivStatus: ivRes.status,
          iv: ivRes.status === 'OK' ? roundTo(ivRes.iv, 4) : null,
          ivReason: ivRes.status === 'UNAVAILABLE' ? ivRes.reason : null,
        };
      });

      await this.chainModel.create({
        userId: demoUser.id,
        symbol: 'NIFTY',
        expiry: DEMO_EXPIRY,
        spot: DEMO_SPOT,
        lotSize: DEMO_LOT_SIZE,
        riskFreeRatePercent: DEMO_RATE_PERCENT,
        snapshotTime: DEMO_SNAPSHOT_TIME,
        contracts,
      });

      this.logger.log(`Seeded sample NIFTY option chain snapshot for ${DEMO_USER_EMAIL}`);
    } catch (error) {
      this.logger.warn(`Demo chain seed skipped: ${(error as Error).message}`);
    }
  }
}
