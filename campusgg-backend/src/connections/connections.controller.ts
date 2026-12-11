import {
  Body,
  Put,
  Optional,
  Controller,
  ForbiddenException,
  Header,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { DirectMessageEvents } from '../direct-messages/direct-message-events';
import { ReportDto } from '../forum/report.dto';
import { IsBoolean, IsString, MaxLength, MinLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { SteamService } from '../steam/steam.service';
import { ConnectionsService } from './connections.service';

export class SearchConnectionsQueryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  q!: string;
}

class SetEndorsementDto {
  @IsBoolean()
  endorsed!: boolean;
}

@Controller('connections')
@UseGuards(JwtAuthGuard)
export class ConnectionsController {
  constructor(private readonly service: ConnectionsService, private readonly steam: SteamService, @Optional() private readonly events?: DirectMessageEvents) {}

  private async notifyChange<T>(viewer: string, target: string, mutation: Promise<T>) {
    const result = await mutation;
    this.events?.publish(viewer, target, 'connections:changed');
    return result;
  }

  @Get()
  friends(@Req() req: AuthenticatedRequest) {
    return this.service.list(req.user!.id, 'friend');
  }

  @Get('recent')
  recent(@Req() req: AuthenticatedRequest) {
    return this.service.recent(req.user!.id);
  }

  @Get('incoming')
  incoming(@Req() req: AuthenticatedRequest) {
    return this.service.list(req.user!.id, 'incoming');
  }

  @Get('outgoing')
  outgoing(@Req() req: AuthenticatedRequest) {
    return this.service.list(req.user!.id, 'outgoing');
  }

  @Get('search')
  search(
    @Req() req: AuthenticatedRequest,
    @Query() query: SearchConnectionsQueryDto,
  ) {
    return this.service.search(req.user!.id, query.q);
  }

  @Get('status/:userId')
  status(
    @Req() req: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) id: string,
  ) {
    return this.service.status(req.user!.id, id);
  }

  @Get(':userId/profile')
  profile(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) id: string) {
    return this.service.profile(req.user!.id, id);
  }

  @Get(':userId/preview')
  @Header('Cache-Control', 'private, no-store')
  preview(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) id: string) {
    return this.service.preview(req.user!.id, id);
  }

  @Get(':userId/steam')
  @Header('Cache-Control', 'private, no-store')
  async steamPlaytime(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) id: string) {
    const target = await this.service.status(req.user!.id, id);
    if (target.relationship !== 'friend')
      throw new ForbiddenException('An accepted friendship is required.');

    const stats = await this.steam.getStats(target.userId, { top: 10, refresh: false });
    return {
      status: stats.status,
      games: (stats.topGames ?? []).map(({ appId, name, playtimeForeverMinutes }) =>
        ({ appId, name, minutes: playtimeForeverMinutes })),
    };
  }

  @Put(':userId/endorsement')
  endorse(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) id: string, @Body() body: SetEndorsementDto) {
    return this.service.profile(req.user!.id, id, body.endorsed);
  }

  @Post(':userId/report')
  report(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) id: string, @Body() body: ReportDto) {
    return this.service.report(req.user!.id, id, body);
  }

  @Post('request/:userId')
  request(
    @Req() req: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) id: string,
  ) {
    return this.notifyChange(req.user!.id, id, this.service.request(req.user!.id, id));
  }

  @Patch('accept/:userId')
  async accept(
    @Req() req: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) id: string,
  ) {
    const result = await this.notifyChange(req.user!.id, id, this.service.accept(req.user!.id, id));
    this.events?.publish(req.user!.id, id);
    return result;
  }

  @Delete('decline/:userId')
  decline(
    @Req() req: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) id: string,
  ) {
    return this.notifyChange(req.user!.id, id, this.service.decline(req.user!.id, id));
  }

  @Delete('cancel/:userId')
  cancel(
    @Req() req: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) id: string,
  ) {
    return this.notifyChange(req.user!.id, id, this.service.cancel(req.user!.id, id));
  }

  @Delete(':userId')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('userId', ParseUUIDPipe) id: string,
  ) {
    return this.notifyChange(req.user!.id, id, this.service.remove(req.user!.id, id));
  }
}
