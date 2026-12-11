import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import {
  ListAppealsDto,
  ReportType,
  ReviewAppealDto,
} from './admin-reports.dto';
import { AdminReportsService } from './admin-reports.service';

@Controller('admin/appeals')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminAppealsController {
  constructor(private readonly reports: AdminReportsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Req() request: AuthenticatedRequest, @Query() query: ListAppealsDto) {
    if (!request.user?.id) throw new UnauthorizedException();
    return this.reports.listAppeals(request.user.id, query);
  }

  @Patch(':type/:id')
  @Header('Cache-Control', 'private, no-store')
  review(
    @Req() request: AuthenticatedRequest,
    @Param('type', new ParseEnumPipe(ReportType)) type: ReportType,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReviewAppealDto,
  ) {
    if (!request.user?.id) throw new UnauthorizedException();
    return this.reports.reviewAppeal(request.user.id, type, id, body);
  }
}
