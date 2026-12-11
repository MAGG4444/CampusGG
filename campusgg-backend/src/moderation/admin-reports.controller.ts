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
  ListReportsDto,
  ReportType,
  ReviewReportDto,
} from './admin-reports.dto';
import { AdminReportsService } from './admin-reports.service';

@Controller('admin/reports')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminReportsController {
  constructor(private readonly reports: AdminReportsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Query() query: ListReportsDto) {
    return this.reports.list(query);
  }

  @Patch(':type/:id')
  @Header('Cache-Control', 'private, no-store')
  review(
    @Param('type', new ParseEnumPipe(ReportType)) type: ReportType,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() decision: ReviewReportDto,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!request.user?.id) throw new UnauthorizedException();
    return this.reports.review(type, id, request.user.id, decision);
  }
}
