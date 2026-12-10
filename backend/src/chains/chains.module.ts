import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { ChainsController } from './chains.controller';
import { ChainsService } from './chains.service';
import { OptionChainSnapshot, OptionChainSnapshotSchema } from './schemas/option-chain.schema';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: OptionChainSnapshot.name, schema: OptionChainSnapshotSchema },
    ]),
  ],
  controllers: [ChainsController],
  providers: [ChainsService],
  exports: [ChainsService, MongooseModule],
})
export class ChainsModule {}
