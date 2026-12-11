import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { AddUserProfile1792368000000 } from './migrations/add-user-profile-fields';
import { AddUserGamingProfiles1792368002000 } from './migrations/add-user-gaming-profiles';
import { AddLobbyMessages1792368003000 } from './migrations/add-lobby-messages';
import { OneLobbyPerUser1792368004000 } from './migrations/one-lobby-per-user';
import { AddLobbyReadPosition1792368005000 } from './migrations/add-lobby-read-position';
import { AddSteamAccount1792368006000 } from './migrations/add-steam-account';
import { AddLobbyNeededRoles1792368007000 } from './migrations/add-lobby-needed-roles';
import { AddForumChannels1792368006000 } from './migrations/add-forum-channels';
import { AddForumChannelFollows1792368007000 } from './migrations/add-forum-channel-follows';
import { AddForumRankingIndexes1792368008000 } from './migrations/add-forum-ranking-indexes';
import { AddForumPostFollows1792368009000 } from './migrations/add-forum-post-follows';
import { AddForumCommentThreads1792368010000 } from './migrations/add-forum-comment-threads';
import { AddForumReports1792368011000 } from './migrations/add-forum-reports';
import { AddForumCommentTombstones1792368012000 } from './migrations/add-forum-comment-tombstones';
import { AddConnections1792368013000 } from './migrations/add-connections';
import { AddDirectMessages1792368014000 } from './migrations/add-direct-messages';
import { AddSharedLobbyHistory1792368015000 } from './migrations/add-shared-lobby-history';

import { AddLobbyInvitations1792368016000 } from './migrations/add-lobby-invitations';
import { AddPlayerFeedback1792368017000 } from './migrations/1792368017000-add-player-feedback';

import { AddProfilePictures1792368018000 } from './migrations/1792368018000-add-profile-pictures';
import { ReplaceItTakesTwoChannel1792368018000 } from './migrations/replace-it-takes-two-channel';
import { AddCommentDislikes1792368021000 } from './migrations/add-comment-dislikes';
import { AddPostDislikes1792368020000 } from './migrations/add-post-dislikes';
import { RenameDotaChannel1792368019000 } from './migrations/rename-dota-channel';
import { AddForumNotifications1792368022000 } from './migrations/add-forum-notifications';
import { AddForumPostImages1792368023000 } from './migrations/add-forum-post-images';
import { AddForumMedia1792368023000 } from './migrations/add-forum-media';
import { AddForumPostComposition1792368024000 } from './migrations/add-forum-post-composition';
import { MigratePostImagesToMedia1792368025000 } from './migrations/migrate-post-images-to-media';
import { AddUserAdmin1792368026000 } from './migrations/add-user-admin';
import { AddReportModeration1792368027000 } from './migrations/add-report-moderation';
import { AddModerationActions1792368028000 } from './migrations/add-moderation-actions';
import { AddModerationNoticeReadAt1792368029000 } from './migrations/add-moderation-notice-read-at';
import { AddModerationAppeals1792368030000 } from './migrations/add-moderation-appeals';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  schema: process.env.DATABASE_SCHEMA || 'public',
  synchronize: false,
  migrations: [
    AddUserProfile1792368000000,
    AddUserGamingProfiles1792368002000,
    AddLobbyMessages1792368003000,
    OneLobbyPerUser1792368004000,
    AddLobbyReadPosition1792368005000,
    AddSteamAccount1792368006000,
    AddLobbyNeededRoles1792368007000,
    AddForumChannels1792368006000,
    AddForumChannelFollows1792368007000,
    AddForumRankingIndexes1792368008000,
    AddForumPostFollows1792368009000,
    AddForumCommentThreads1792368010000,
    AddForumReports1792368011000,
    AddForumCommentTombstones1792368012000,
    AddConnections1792368013000,
    AddDirectMessages1792368014000,
    AddSharedLobbyHistory1792368015000,
    AddLobbyInvitations1792368016000,
    AddPlayerFeedback1792368017000,
    AddProfilePictures1792368018000,
    ReplaceItTakesTwoChannel1792368018000,
    RenameDotaChannel1792368019000,
    AddPostDislikes1792368020000,
    AddCommentDislikes1792368021000,
    AddForumNotifications1792368022000,
    AddForumPostImages1792368023000,
    AddForumMedia1792368023000,
    AddForumPostComposition1792368024000,
    MigratePostImagesToMedia1792368025000,
    AddUserAdmin1792368026000,
    AddReportModeration1792368027000,
    AddModerationActions1792368028000,
    AddModerationNoticeReadAt1792368029000,
    AddModerationAppeals1792368030000,
  ],
  migrationsTransactionMode: 'all',
});
