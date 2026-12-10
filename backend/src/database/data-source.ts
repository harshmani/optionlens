import 'dotenv/config';
import { DataSource } from 'typeorm';
import { UserEntity } from '../auth/entities/user.entity';
import { StrategyEntity } from '../strategies/entities/strategy.entity';
import { StrategyLegEntity } from '../strategies/entities/strategy-leg.entity';
import { InitialSchema1700000000000 } from './migrations/1700000000000-InitialSchema';

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL || 'postgres://optionlens:optionlens@localhost:5432/optionlens',
  entities: [UserEntity, StrategyEntity, StrategyLegEntity],
  migrations: [InitialSchema1700000000000],
  synchronize: false,
});
