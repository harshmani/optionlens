import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { UserEntity } from './auth/entities/user.entity';
import { ChainsModule } from './chains/chains.module';
import { OptionChainSnapshot, OptionChainSnapshotSchema } from './chains/schemas/option-chain.schema';
import { InitialSchema1700000000000 } from './database/migrations/1700000000000-InitialSchema';
import { ExplainModule } from './explain/explain.module';
import { HealthController } from './health.controller';
import { SeedService } from './seed.service';
import { StrategyLegEntity } from './strategies/entities/strategy-leg.entity';
import { StrategyEntity } from './strategies/entities/strategy.entity';
import { StrategiesModule } from './strategies/strategies.module';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres',
        url:
          process.env.DATABASE_URL || 'postgres://optionlens:optionlens@localhost:5432/optionlens',
        entities: [UserEntity, StrategyEntity, StrategyLegEntity],
        migrations: [InitialSchema1700000000000],
        migrationsRun: true,
        synchronize: false,
        ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
      }),
    }),
    MongooseModule.forRoot(process.env.MONGODB_URI || 'mongodb://localhost:27017/optionlens'),
    TypeOrmModule.forFeature([UserEntity]),
    MongooseModule.forFeature([
      { name: OptionChainSnapshot.name, schema: OptionChainSnapshotSchema },
    ]),
    AuthModule,
    ChainsModule,
    StrategiesModule,
    ExplainModule,
  ],
  controllers: [HealthController],
  providers: [SeedService],
})
export class AppModule {}
