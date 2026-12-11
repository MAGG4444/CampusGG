import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module';
import { ConnectionsModule } from '../connections/connections.module';
import { User } from '../users/user.entity';

import { ForumRankingService } from './forum-ranking.service';
import { ForumRankingController } from './forum-ranking.controller';
import { ForumChannelFollow } from './forum-channel-follow.entity';
import { ForumFollowsController } from './forum-follows.controller';
import { ForumFollowsService } from './forum-follows.service';
import { ForumChannel } from './forum-channel.entity';
import { ForumChannelsController } from './forum-channels.controller';
import { ForumChannelsService } from './forum-channels.service';

import { ForumPost } from './forum-post.entity';
import { ForumComment } from './forum-comment.entity';
import { ForumCommentLike } from './forum-comment-like.entity';
import { ForumReport } from './forum-report.entity';
import { ForumReportsController } from './forum-reports.controller';
import { ForumPostLike } from './forum-post-like.entity';

import { ForumController } from './forum.controller';
import { ForumService } from './forum.service';
import { ForumMedia } from './forum-media.entity';
import { ForumMediaController } from './forum-media.controller';
import { ForumMediaService } from './forum-media.service';

import { ForumCommentsController } from './forum-comments.controller';
import { ForumCommentsService } from './forum-comments.service';

import { ForumLikeStatusController } from './forum-like-status.controller';
import { ForumPostFollow } from './forum-post-follow.entity';
import { ForumPostFollowsController } from './forum-post-follows.controller';
import { ForumPostFollowsService } from './forum-post-follows.service';
import { ForumNotification } from './forum-notification.entity';
import { ForumNotificationsController } from './forum-notifications.controller';
import { ForumNotificationsService } from './forum-notifications.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ForumChannel,
      ForumChannelFollow,
      ForumPost,
      ForumMedia,
      ForumComment,
      ForumCommentLike,
      ForumReport,
      ForumPostLike,
      ForumPostFollow,
      ForumNotification,
      User,
    ]),
    AuthModule,
    ConnectionsModule,
  ],
  controllers: [
    ForumNotificationsController,
    ForumController,
    ForumMediaController,
    ForumChannelsController,
    ForumFollowsController,
    ForumRankingController,
    ForumCommentsController,
    ForumReportsController,
    ForumLikeStatusController,
    ForumPostFollowsController,
  ],
  providers: [
    ForumService,
    ForumMediaService,
    ForumCommentsService,
    ForumChannelsService,
    ForumFollowsService,
    ForumRankingService,
    ForumPostFollowsService,
    ForumNotificationsService,
  ],
})
export class ForumModule {}
