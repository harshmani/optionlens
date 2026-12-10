import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { AuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import { ChainsService } from './chains.service';
import { UploadChainDto } from './dto/upload-chain.dto';

@Controller('chains')
@UseGuards(AuthGuard)
export class ChainsController {
  constructor(private readonly chainsService: ChainsService) {}

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!file.originalname.toLowerCase().endsWith('.csv')) {
          return cb(new BadRequestException('Please upload a .csv file.'), false);
        }
        cb(null, true);
      },
    }),
  )
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadChainDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.chainsService.upload(file, dto, req.user.sub);
  }

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.chainsService.list(req.user.sub);
  }

  @Get(':id')
  get(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.chainsService.get(id, req.user.sub);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.chainsService.remove(id, req.user.sub);
  }
}
