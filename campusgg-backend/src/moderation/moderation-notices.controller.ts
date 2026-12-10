import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import {
  MarkModerationNoticesReadDto,
  ReportType,
  SubmitAppealDto,
} from './admin-reports.dto';
import { AdminReportsService } from './admin-reports.service';

@Controller('users/me/moderation-notices')
@UseGuards(JwtAuthGuard)
export class ModerationNoticesController {
  constructor(private readonly reports: AdminReportsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Req() request: AuthenticatedRequest) {
    if (!request.user?.id) throw new UnauthorizedException();
    return this.reports.notices(request.user.id);
  }

  @Post(':type/:id/appeal')
  @Header('Cache-Control', 'private, no-store')
  submitAppeal(
    @Req() request: AuthenticatedRequest,
    @Param('type', new ParseEnumPipe(ReportType)) type: ReportType,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SubmitAppealDto,
  ) {
    if (!request.user?.id) throw new UnauthorizedException();
    return this.reports.submitAppeal(request.user.id, type, id, body.reason);
  }

  @Patch('read')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  markRead(
    @Req() request: AuthenticatedRequest,
    @Body() body: MarkModerationNoticesReadDto,
  ) {
    if (!request.user?.id) throw new UnauthorizedException();
    return this.reports.markNoticesRead(request.user.id, body.notices);
  }
}
