import {
  BadRequestException,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import {
  forumNotificationCategories,
  ForumNotificationsService,
} from './forum-notifications.service';
import type { ForumNotificationCategory } from './forum-notifications.service';

@Controller('forum/notifications')
@UseGuards(JwtAuthGuard)
export class ForumNotificationsController {
  constructor(private readonly notifications: ForumNotificationsService) {}

  private userId(request: AuthenticatedRequest): string {
    if (!request.user?.id) throw new UnauthorizedException();
    return request.user.id;
  }

  @Get()
  list(
    @Req() request: AuthenticatedRequest,
    @Query('before', new ParseUUIDPipe({ optional: true })) before?: string,
    @Query('category') category?: ForumNotificationCategory,
  ) {
    if (
      category !== undefined &&
      (typeof category !== 'string' ||
        !Object.hasOwn(forumNotificationCategories, category))
    ) {
      throw new BadRequestException('Invalid notification category');
    }
    return this.notifications.list(this.userId(request), before, category);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  get(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notifications.get(this.userId(request), id);
  }

  @Patch('read')
  @HttpCode(204)
  markAllRead(@Req() request: AuthenticatedRequest) {
    return this.notifications.markRead(this.userId(request));
  }

  @Patch(':id/read')
  @HttpCode(204)
  markRead(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notifications.markRead(this.userId(request), id);
  }
}
