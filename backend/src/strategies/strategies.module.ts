import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { ChainsModule } from '../chains/chains.module';
import { StrategyLegEntity } from './entities/strategy-leg.entity';
import { StrategyEntity } from './entities/strategy.entity';
import { AnalysisSnapshot, AnalysisSnapshotSchema } from './schemas/analysis-snapshot.schema';
import { StrategiesController } from './strategies.controller';
import { StrategiesService } from './strategies.service';

@Module({
  imports: [
    AuthModule,
    ChainsModule,
    TypeOrmModule.forFeature([StrategyEntity, StrategyLegEntity]),
    MongooseModule.forFeature([{ name: AnalysisSnapshot.name, schema: AnalysisSnapshotSchema }]),
  ],
  controllers: [StrategiesController],
  providers: [StrategiesService],
  exports: [StrategiesService],
})
export class StrategiesModule {}
