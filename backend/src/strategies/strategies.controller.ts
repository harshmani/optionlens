import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import { AnalyzeStrategyDto, CreateStrategyDto, PresetStrategyDto } from './dto/strategy.dto';
import { StrategiesService } from './strategies.service';

@Controller('strategies')
@UseGuards(AuthGuard)
export class StrategiesController {
  constructor(private readonly strategiesService: StrategiesService) {}

  @Get('presets')
  presets() {
    return this.strategiesService.getPresets();
  }

  @Post('preset')
  buildPreset(@Body() dto: PresetStrategyDto, @Req() req: AuthenticatedRequest) {
    return this.strategiesService.buildPreset(dto, req.user.sub);
  }

  @Post('analyze')
  analyze(@Body() dto: AnalyzeStrategyDto, @Req() req: AuthenticatedRequest) {
    return this.strategiesService.analyze(dto, req.user.sub);
  }

  @Get('analyses')
  listAnalyses(@Req() req: AuthenticatedRequest) {
    return this.strategiesService.listAnalyses(req.user.sub);
  }

  @Get('analyses/:id')
  getAnalysis(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.strategiesService.getAnalysis(id, req.user.sub);
  }

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.strategiesService.list(req.user.sub);
  }

  @Post()
  create(@Body() dto: CreateStrategyDto, @Req() req: AuthenticatedRequest) {
    return this.strategiesService.create(dto, req.user.sub);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.strategiesService.remove(id, req.user.sub);
  }
}
