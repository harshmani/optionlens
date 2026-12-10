import { Body, Controller, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import { ChainsService } from '../chains/chains.service';
import { StrategiesService } from '../strategies/strategies.service';
import { ExplainAnalysisDto } from './dto/explain.dto';
import { EXPLAIN_SERVICE, ExplainService } from './explain.interface';

@Controller('explain')
@UseGuards(AuthGuard)
export class ExplainController {
  constructor(
    @Inject(EXPLAIN_SERVICE) private readonly explainService: ExplainService,
    private readonly strategiesService: StrategiesService,
    private readonly chainsService: ChainsService,
  ) {}

  @Post()
  async explain(@Body() dto: ExplainAnalysisDto, @Req() req: AuthenticatedRequest) {
    const analysis = await this.strategiesService.getAnalysis(dto.analysisId, req.user.sub);
    const chain = await this.chainsService.get(analysis.chainSnapshotId, req.user.sub);

    const result = await this.explainService.explain({
      strategyName: dto.strategyName ?? analysis.strategyName,
      symbol: chain.symbol,
      spot: analysis.spot,
      lotSize: analysis.lotSize,
      netPremium: analysis.netPremium,
      maxProfit: analysis.maxProfit,
      maxLoss: analysis.maxLoss,
      breakevens: analysis.breakevens,
      legs: analysis.legs,
      netGreeks: analysis.netGreeks,
    });

    await this.strategiesService.attachExplanation(dto.analysisId, req.user.sub, {
      text: result.explanation,
      provider: result.provider,
      model: result.model,
      generatedAt: new Date(),
    });

    return result;
  }
}
