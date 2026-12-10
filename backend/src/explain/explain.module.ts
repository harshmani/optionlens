import { Logger, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ChainsModule } from '../chains/chains.module';
import { StrategiesModule } from '../strategies/strategies.module';
import { ExplainController } from './explain.controller';
import { EXPLAIN_SERVICE } from './explain.interface';
import { LlmExplainProvider } from './llm-explain.provider';
import { MockExplainProvider } from './mock-explain.provider';

@Module({
  imports: [AuthModule, StrategiesModule, ChainsModule],
  controllers: [ExplainController],
  providers: [
    MockExplainProvider,
    LlmExplainProvider,
    {
      provide: EXPLAIN_SERVICE,
      inject: [MockExplainProvider, LlmExplainProvider],
      useFactory: (mock: MockExplainProvider, llm: LlmExplainProvider) => {
        const logger = new Logger('ExplainModule');
        const configured = (process.env.LLM_PROVIDER || 'mock').toLowerCase();
        const hasKey = Boolean(process.env.LLM_API_KEY?.trim());
        if (configured !== 'mock' && hasKey) {
          logger.log(`Using real LLM explain provider (${configured})`);
          return llm;
        }
        if (configured !== 'mock' && !hasKey) {
          logger.warn(
            `LLM_PROVIDER=${configured} requested without LLM_API_KEY; falling back to MockExplainProvider.`,
          );
        } else {
          logger.log('Using MockExplainProvider (LLM_PROVIDER=mock)');
        }
        return mock;
      },
    },
  ],
})
export class ExplainModule {}
