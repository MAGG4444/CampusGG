import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';

// @nestjs/jwt is ESM-only; the service under test never calls it directly.
jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));

import type { ConnectionsService } from '../connections/connections.service';
import type { RedisService } from '../redis/redis.service';
import type { User } from '../users/user.entity';
import { SteamApiError } from './steam-api.error';
import type { SteamApiService } from './steam-api.service';
import { SteamLinkError } from './steam-link.error';
import type { SteamOpenIdService } from './steam-openid.service';
import { SteamService } from './steam.service';
import type {
  CachedSteamStats,
  FriendSteamStatsQueryDto,
  SteamGameDto,
  SteamStatsQueryDto,
  SteamStatsSnapshot,
} from './dto/steam-stats.dto';

const USER_ID = 'user-1';
const FRIEND_ID = 'user-2';
const STEAM_ID = '76561198000000000';
const FRIEND_STEAM_ID = '76561198000000001';
const CACHE_KEY = `steam:stats:${USER_ID}`;
const FRIEND_CACHE_KEY = `steam:stats:${FRIEND_ID}`;
const FRONTEND_URL = 'http://localhost:5173';

function game(
  appId: number,
  playtimeForeverMinutes = appId * 60,
): SteamGameDto {
  return {
    appId,
    name: `Game ${appId}`,
    playtimeForeverMinutes,
    playtimeForeverHours: playtimeForeverMinutes / 60,
    playtime2WeeksMinutes: 0,
    playtime2WeeksHours: 0,
    iconUrl: null,
  };
}

function snapshot(
  overrides: Partial<SteamStatsSnapshot> = {},
): SteamStatsSnapshot {
  return {
    status: 'OK',
    gameCount: 2,
    topGames: [game(730, 7260), game(570, 120)],
    cs2: game(730, 7260),
    dota2: game(570, 120),
    ...overrides,
  };
}

function query(overrides: Partial<SteamStatsQueryDto> = {}) {
  return {
    top: 10,
    refresh: false,
    ...overrides,
  } as SteamStatsQueryDto;
}

describe('SteamService', () => {
  let usersRepository: {
    findOne: jest.Mock;
    update: jest.Mock;
  };
  let openIdService: {
    createLinkUrl: jest.Mock;
    verifyCallback: jest.Mock;
  };
  let steamApiService: {
    getOwnedGames: jest.Mock;
    getActivity: jest.Mock;
    getGameAchievements: jest.Mock;
  };
  let redisService: {
    tryGet: jest.Mock;
    trySet: jest.Mock<
      ReturnType<RedisService['trySet']>,
      Parameters<RedisService['trySet']>
    >;
    tryDelete: jest.Mock;
  };
  let connectionsService: { assertFriends: jest.Mock };
  let service: SteamService;

  const linkedUser = (overrides: Record<string, unknown> = {}) => ({
    id: USER_ID,
    steamId: STEAM_ID,
    steamLinkedAt: new Date('2026-01-02T03:04:05.000Z'),
    ...overrides,
  });

  beforeEach(() => {
    jest.resetAllMocks();

    usersRepository = {
      findOne: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    openIdService = {
      createLinkUrl: jest.fn(),
      verifyCallback: jest.fn(),
    };
    steamApiService = {
      getOwnedGames: jest.fn(),
      getActivity: jest.fn(),
      getGameAchievements: jest.fn(),
    };
    redisService = {
      tryGet: jest.fn().mockResolvedValue(null),
      trySet: jest
        .fn<
          ReturnType<RedisService['trySet']>,
          Parameters<RedisService['trySet']>
        >()
        .mockResolvedValue(undefined),
      tryDelete: jest.fn().mockResolvedValue(undefined),
    };
    connectionsService = {
      assertFriends: jest.fn().mockResolvedValue(undefined),
    };

    service = new SteamService(
      usersRepository as unknown as Repository<User>,
      openIdService as unknown as SteamOpenIdService,
      steamApiService as unknown as SteamApiService,
      redisService as unknown as RedisService,
      new ConfigService({ FRONTEND_BASE_URL: `${FRONTEND_URL}/` }),
      connectionsService as unknown as ConnectionsService,
    );
  });

  describe('createLinkUrl', () => {
    it('delegates to the OpenID service for the current user', async () => {
      openIdService.createLinkUrl.mockResolvedValue({
        url: 'https://steamcommunity.com/openid/login?x=1',
      });

      await expect(service.createLinkUrl(USER_ID)).resolves.toEqual({
        url: 'https://steamcommunity.com/openid/login?x=1',
      });
      expect(openIdService.createLinkUrl).toHaveBeenCalledWith(USER_ID);
    });
  });

  describe('handleCallback', () => {
    it('links the account and redirects to the profile on success', async () => {
      openIdService.verifyCallback.mockResolvedValue({
        userId: USER_ID,
        steamId: STEAM_ID,
      });
      usersRepository.findOne
        .mockResolvedValueOnce({ id: USER_ID, steamId: null })
        .mockResolvedValueOnce(null);

      await expect(service.handleCallback({})).resolves.toBe(
        `${FRONTEND_URL}/profile?steam=linked`,
      );

      expect(usersRepository.update).toHaveBeenCalledWith(
        USER_ID,
        expect.objectContaining({
          steamId: STEAM_ID,
          steamLinkedAt: expect.any(Date) as Date,
          steamSyncedAt: null,
          steamCs2PlaytimeMinutes: null,
          steamDota2PlaytimeMinutes: null,
        }),
      );
      expect(redisService.tryDelete).toHaveBeenCalledWith(CACHE_KEY);
    });

    it('does not rewrite an already-matching link', async () => {
      openIdService.verifyCallback.mockResolvedValue({
        userId: USER_ID,
        steamId: STEAM_ID,
      });
      usersRepository.findOne.mockResolvedValueOnce(linkedUser());

      await expect(service.handleCallback({})).resolves.toBe(
        `${FRONTEND_URL}/profile?steam=linked`,
      );

      expect(usersRepository.update).not.toHaveBeenCalled();
      expect(redisService.tryDelete).not.toHaveBeenCalled();
    });

    it('rejects a Steam account already linked to another user', async () => {
      openIdService.verifyCallback.mockResolvedValue({
        userId: USER_ID,
        steamId: STEAM_ID,
      });
      usersRepository.findOne
        .mockResolvedValueOnce({ id: USER_ID, steamId: null })
        .mockResolvedValueOnce({ id: 'user-2', steamId: STEAM_ID });

      await expect(service.handleCallback({})).resolves.toBe(
        `${FRONTEND_URL}/profile?steam=error&reason=already_linked`,
      );

      expect(usersRepository.update).not.toHaveBeenCalled();
    });

    it('maps a unique-index race to an already_linked redirect', async () => {
      openIdService.verifyCallback.mockResolvedValue({
        userId: USER_ID,
        steamId: STEAM_ID,
      });
      usersRepository.findOne
        .mockResolvedValueOnce({ id: USER_ID, steamId: null })
        .mockResolvedValueOnce(null);
      usersRepository.update.mockRejectedValue({ code: '23505' });

      await expect(service.handleCallback({})).resolves.toBe(
        `${FRONTEND_URL}/profile?steam=error&reason=already_linked`,
      );
    });

    it('redirects with the OpenID failure reason', async () => {
      openIdService.verifyCallback.mockRejectedValue(
        new SteamLinkError('invalid_state', 'bad state'),
      );

      await expect(service.handleCallback({})).resolves.toBe(
        `${FRONTEND_URL}/profile?steam=error&reason=invalid_state`,
      );
      expect(usersRepository.update).not.toHaveBeenCalled();
    });

    it('redirects with unexpected for unknown failures', async () => {
      openIdService.verifyCallback.mockRejectedValue(new Error('boom'));

      await expect(service.handleCallback({})).resolves.toBe(
        `${FRONTEND_URL}/profile?steam=error&reason=unexpected`,
      );
    });
  });

  describe('unlinkSteam', () => {
    it('clears Steam fields and cached stats', async () => {
      usersRepository.findOne.mockResolvedValue(linkedUser());

      await expect(service.unlinkSteam(USER_ID)).resolves.toEqual({
        status: 'NOT_LINKED',
      });

      expect(usersRepository.update).toHaveBeenCalledWith(USER_ID, {
        steamId: null,
        steamLinkedAt: null,
        steamSyncedAt: null,
        steamCs2PlaytimeMinutes: null,
        steamDota2PlaytimeMinutes: null,
      });
      expect(redisService.tryDelete).toHaveBeenCalledWith(CACHE_KEY);
    });

    it('does nothing when no Steam account is linked', async () => {
      usersRepository.findOne.mockResolvedValue({
        id: USER_ID,
        steamId: null,
      });

      await expect(service.unlinkSteam(USER_ID)).resolves.toEqual({
        status: 'NOT_LINKED',
      });

      expect(usersRepository.update).not.toHaveBeenCalled();
      expect(redisService.tryDelete).not.toHaveBeenCalled();
    });

    it('throws NotFoundException for an unknown user', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      await expect(service.unlinkSteam(USER_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('Steam activity and achievements', () => {
    const activity = {
      currentGame: { name: 'Dota 2' },
      presenceStatus: 'VISIBLE',
      recentGames: [game(570)],
    };
    const achievements = { status: 'OK', unlocked: 1, total: 2, recent: [] };

    it('reads activity for the linked account and uses a short cache lifetime', async () => {
      usersRepository.findOne.mockResolvedValue(linkedUser());
      steamApiService.getActivity.mockResolvedValue(activity);
      await expect(service.getActivity(USER_ID)).resolves.toEqual(activity);

      expect(steamApiService.getActivity).toHaveBeenCalledWith(STEAM_ID);
      expect(redisService.trySet).toHaveBeenCalledWith(
        `steam:activity:${STEAM_ID}`,
        JSON.stringify(activity),
        45,
      );
      expect(connectionsService.assertFriends).not.toHaveBeenCalled();
    });

    it('scopes achievements to the linked Steam account and selected game', async () => {
      usersRepository.findOne.mockResolvedValue(
        linkedUser({ id: FRIEND_ID, steamId: FRIEND_STEAM_ID }),
      );
      steamApiService.getGameAchievements.mockResolvedValue(achievements);
      await expect(
        service.getAchievements(USER_ID, 730, FRIEND_ID),
      ).resolves.toEqual(achievements);

      expect(connectionsService.assertFriends).toHaveBeenCalledWith(
        USER_ID,
        FRIEND_ID,
      );
      expect(steamApiService.getGameAchievements).toHaveBeenCalledWith(
        FRIEND_STEAM_ID,
        730,
      );
      expect(redisService.trySet).toHaveBeenCalledWith(
        `steam:achievements:${FRIEND_STEAM_ID}:730`,
        JSON.stringify(achievements),
        300,
      );
    });

    it('rechecks the Steam link and friendship before serving cached activity', async () => {
      usersRepository.findOne.mockResolvedValue(
        linkedUser({ id: FRIEND_ID, steamId: FRIEND_STEAM_ID }),
      );
      redisService.tryGet.mockResolvedValue(JSON.stringify(activity));

      await expect(service.getActivity(USER_ID, FRIEND_ID)).resolves.toEqual(
        activity,
      );
      expect(redisService.tryGet).toHaveBeenCalledWith(
        `steam:activity:${FRIEND_STEAM_ID}`,
      );
      expect(steamApiService.getActivity).not.toHaveBeenCalled();

      connectionsService.assertFriends.mockRejectedValue(
        new ForbiddenException(),
      );
      await expect(
        service.getActivity(USER_ID, FRIEND_ID),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.getAchievements(USER_ID, 730, FRIEND_ID),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(usersRepository.findOne).toHaveBeenCalledTimes(1);
      expect(redisService.tryGet).toHaveBeenCalledTimes(1);
      expect(steamApiService.getGameAchievements).not.toHaveBeenCalled();
    });

    it('does not serve cached Steam data after unlinking or for unknown profiles', async () => {
      usersRepository.findOne.mockResolvedValue(linkedUser({ steamId: null }));
      await expect(service.getActivity(USER_ID)).resolves.toEqual({
        status: 'NOT_LINKED',
      });
      await expect(service.getAchievements(USER_ID, 570)).resolves.toEqual({
        status: 'NOT_LINKED',
      });
      usersRepository.findOne.mockResolvedValue(null);
      await expect(service.getActivity(USER_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(redisService.tryGet).not.toHaveBeenCalled();
      expect(steamApiService.getActivity).not.toHaveBeenCalled();
      expect(steamApiService.getGameAchievements).not.toHaveBeenCalled();
    });

    it('refetches an invalid cache entry and keeps unavailable achievements briefly', async () => {
      const unavailable = {
        status: 'UNAVAILABLE',
        unlocked: 0,
        total: 0,
        recent: [],
      };
      usersRepository.findOne.mockResolvedValue(linkedUser());
      redisService.tryGet.mockResolvedValue(JSON.stringify(activity));
      steamApiService.getGameAchievements.mockResolvedValue(unavailable);

      await expect(service.getAchievements(USER_ID, 570)).resolves.toEqual(
        unavailable,
      );
      const key = `steam:achievements:${STEAM_ID}:570`;
      expect(redisService.tryDelete).toHaveBeenCalledWith(key);
      expect(redisService.trySet).toHaveBeenCalledWith(
        key,
        JSON.stringify(unavailable),
        30,
      );

      redisService.tryGet.mockResolvedValue(JSON.stringify(unavailable));
      await expect(service.getAchievements(USER_ID, 570)).resolves.toEqual(
        unavailable,
      );
      expect(steamApiService.getGameAchievements).toHaveBeenCalledTimes(1);
    });

    it.each([0, -1, 3.5, 4294967296])(
      'rejects invalid Steam app ID %s',
      async (appId) => {
        await expect(
          service.getAchievements(USER_ID, appId),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(usersRepository.findOne).not.toHaveBeenCalled();
        expect(steamApiService.getGameAchievements).not.toHaveBeenCalled();
      },
    );
  });

  describe('getStats', () => {
    it('returns NOT_LINKED without touching Redis or Steam', async () => {
      usersRepository.findOne.mockResolvedValue({
        id: USER_ID,
        steamId: null,
      });

      await expect(service.getStats(USER_ID, query())).resolves.toEqual({
        status: 'NOT_LINKED',
      });

      expect(redisService.tryGet).not.toHaveBeenCalled();
      expect(steamApiService.getOwnedGames).not.toHaveBeenCalled();
    });

    it('throws NotFoundException for an unknown user', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      await expect(service.getStats(USER_ID, query())).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('returns cached stats without calling Steam', async () => {
      usersRepository.findOne.mockResolvedValue(linkedUser());
      const cached: CachedSteamStats = {
        ...snapshot({
          topGames: [game(730, 7260), game(570, 120), game(440, 60)],
        }),
        fetchedAt: '2026-02-03T04:05:06.000Z',
      };
      redisService.tryGet.mockResolvedValue(JSON.stringify(cached));

      const result = await service.getStats(USER_ID, query({ top: 2 }));

      expect(result).toMatchObject({
        status: 'OK',
        steamId: STEAM_ID,
        profileUrl: `https://steamcommunity.com/profiles/${STEAM_ID}`,
        linkedAt: '2026-01-02T03:04:05.000Z',
        fetchedAt: cached.fetchedAt,
        cached: true,
        gameCount: 2,
      });
      expect(result.topGames).toHaveLength(2);
      expect(result.cs2?.appId).toBe(730);
      expect(result.dota2?.appId).toBe(570);
      expect(steamApiService.getOwnedGames).not.toHaveBeenCalled();
      expect(redisService.trySet).not.toHaveBeenCalled();
    });

    it('bypasses the cache on refresh, persists playtime, and caches OK for 45 minutes', async () => {
      usersRepository.findOne.mockResolvedValue(linkedUser());
      steamApiService.getOwnedGames.mockResolvedValue(snapshot());

      const result = await service.getStats(USER_ID, query({ refresh: true }));

      expect(redisService.tryGet).not.toHaveBeenCalled();
      expect(steamApiService.getOwnedGames).toHaveBeenCalledWith(STEAM_ID);
      expect(redisService.trySet).toHaveBeenCalledWith(
        CACHE_KEY,
        expect.any(String),
        2700,
      );

      const calls = redisService.trySet.mock.calls as [
        string,
        string,
        number,
      ][];
      const persisted = JSON.parse(calls[0][1]) as CachedSteamStats;
      expect(persisted).toMatchObject({
        status: 'OK',
        gameCount: 2,
        cs2: expect.objectContaining({ appId: 730 }) as SteamGameDto,
        dota2: expect.objectContaining({ appId: 570 }) as SteamGameDto,
        fetchedAt: expect.any(String) as string,
      });

      expect(usersRepository.update).toHaveBeenCalledWith(USER_ID, {
        steamSyncedAt: expect.any(Date) as Date,
        steamCs2PlaytimeMinutes: 7260,
        steamDota2PlaytimeMinutes: 120,
      });
      expect(result.cached).toBe(false);
      expect(result.status).toBe('OK');
    });

    it('caches PRIVATE_OR_EMPTY for 5 minutes and returns a privacy hint', async () => {
      usersRepository.findOne.mockResolvedValue(linkedUser());
      steamApiService.getOwnedGames.mockResolvedValue(
        snapshot({
          status: 'PRIVATE_OR_EMPTY',
          gameCount: null,
          topGames: [],
          cs2: null,
          dota2: null,
        }),
      );

      const result = await service.getStats(USER_ID, query());

      expect(redisService.trySet).toHaveBeenCalledWith(
        CACHE_KEY,
        expect.any(String),
        300,
      );
      expect(result.status).toBe('PRIVATE_OR_EMPTY');
      expect(result.message).toContain('Privacy Settings');
      expect(usersRepository.update).not.toHaveBeenCalled();
    });

    it('invalidates a corrupt cache entry before refetching', async () => {
      usersRepository.findOne.mockResolvedValue(linkedUser());
      redisService.tryGet.mockResolvedValue('not-json');
      steamApiService.getOwnedGames.mockResolvedValue(snapshot());

      await service.getStats(USER_ID, query());

      expect(redisService.tryDelete).toHaveBeenCalledWith(CACHE_KEY);
      expect(steamApiService.getOwnedGames).toHaveBeenCalledWith(STEAM_ID);
    });

    it('returns UNAVAILABLE instead of throwing when Steam fails', async () => {
      usersRepository.findOne.mockResolvedValue(linkedUser());
      steamApiService.getOwnedGames.mockRejectedValue(
        new SteamApiError('Steam is temporarily unavailable'),
      );

      const result = await service.getStats(USER_ID, query());

      expect(result).toMatchObject({
        status: 'UNAVAILABLE',
        steamId: STEAM_ID,
        profileUrl: `https://steamcommunity.com/profiles/${STEAM_ID}`,
        linkedAt: '2026-01-02T03:04:05.000Z',
        cached: false,
        message: expect.stringContaining('temporarily unavailable') as string,
      });
      expect(redisService.trySet).not.toHaveBeenCalled();
      expect(usersRepository.update).not.toHaveBeenCalled();
    });

    it('clamps the requested top game count', async () => {
      usersRepository.findOne.mockResolvedValue(linkedUser());
      const cached: CachedSteamStats = {
        ...snapshot({
          topGames: [game(730), game(570), game(440)],
        }),
        fetchedAt: '2026-02-03T04:05:06.000Z',
      };
      redisService.tryGet.mockResolvedValue(JSON.stringify(cached));

      const result = await service.getStats(USER_ID, query({ top: 0 }));

      expect(result.topGames).toHaveLength(1);
    });
  });

  describe('getFriendStats', () => {
    const friend = () => ({
      id: FRIEND_ID,
      steamId: FRIEND_STEAM_ID,
      steamLinkedAt: new Date('2026-01-02T03:04:05.000Z'),
    });
    const friendQuery = (
      overrides: Partial<FriendSteamStatsQueryDto> = {},
    ): FriendSteamStatsQueryDto =>
      ({ top: 5, ...overrides }) as FriendSteamStatsQueryDto;

    it('rejects viewers who are not accepted friends', async () => {
      usersRepository.findOne.mockResolvedValue(friend());
      connectionsService.assertFriends.mockRejectedValue(
        new ForbiddenException(),
      );

      await expect(
        service.getFriendStats(USER_ID, FRIEND_ID, friendQuery()),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(connectionsService.assertFriends).toHaveBeenCalledWith(
        USER_ID,
        FRIEND_ID,
      );
      expect(redisService.tryGet).not.toHaveBeenCalled();
      expect(steamApiService.getOwnedGames).not.toHaveBeenCalled();
    });

    it('throws NotFoundException for an unknown user', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      await expect(
        service.getFriendStats(USER_ID, FRIEND_ID, friendQuery()),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(connectionsService.assertFriends).toHaveBeenCalledWith(
        USER_ID,
        FRIEND_ID,
      );
    });

    it('returns NOT_LINKED when the friend has no Steam account', async () => {
      usersRepository.findOne.mockResolvedValue({
        id: FRIEND_ID,
        steamId: null,
      });

      await expect(
        service.getFriendStats(USER_ID, FRIEND_ID, friendQuery()),
      ).resolves.toEqual({ status: 'NOT_LINKED' });

      expect(connectionsService.assertFriends).toHaveBeenCalledWith(
        USER_ID,
        FRIEND_ID,
      );
      expect(redisService.tryGet).not.toHaveBeenCalled();
      expect(steamApiService.getOwnedGames).not.toHaveBeenCalled();
    });

    it('returns cached friend stats without exposing account metadata', async () => {
      usersRepository.findOne.mockResolvedValue(friend());
      const cached: CachedSteamStats = {
        ...snapshot({
          topGames: [game(730, 7260), game(570, 120), game(440, 60)],
        }),
        fetchedAt: '2026-02-03T04:05:06.000Z',
      };
      redisService.tryGet.mockResolvedValue(JSON.stringify(cached));

      const result = await service.getFriendStats(
        USER_ID,
        FRIEND_ID,
        friendQuery({ top: 2 }),
      );

      expect(result).toMatchObject({
        status: 'OK',
        profileUrl: `https://steamcommunity.com/profiles/${FRIEND_STEAM_ID}`,
        fetchedAt: cached.fetchedAt,
        cached: true,
        gameCount: 2,
      });
      expect(result).not.toHaveProperty('steamId');
      expect(result).not.toHaveProperty('linkedAt');
      expect(result.topGames).toHaveLength(2);
      expect(steamApiService.getOwnedGames).not.toHaveBeenCalled();
      expect(redisService.trySet).not.toHaveBeenCalled();
    });

    it('fetches and caches a friend cache miss without writing user fields', async () => {
      usersRepository.findOne.mockResolvedValue(friend());
      steamApiService.getOwnedGames.mockResolvedValue(snapshot());

      const result = await service.getFriendStats(
        USER_ID,
        FRIEND_ID,
        friendQuery(),
      );

      expect(steamApiService.getOwnedGames).toHaveBeenCalledWith(
        FRIEND_STEAM_ID,
      );
      expect(redisService.trySet).toHaveBeenCalledWith(
        FRIEND_CACHE_KEY,
        expect.any(String),
        2700,
      );
      expect(usersRepository.update).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        status: 'OK',
        cached: false,
      });
    });

    it('caches private friend stats briefly', async () => {
      usersRepository.findOne.mockResolvedValue(friend());
      steamApiService.getOwnedGames.mockResolvedValue(
        snapshot({
          status: 'PRIVATE_OR_EMPTY',
          gameCount: null,
          topGames: [],
          cs2: null,
          dota2: null,
        }),
      );

      const result = await service.getFriendStats(
        USER_ID,
        FRIEND_ID,
        friendQuery(),
      );

      expect(redisService.trySet).toHaveBeenCalledWith(
        FRIEND_CACHE_KEY,
        expect.any(String),
        300,
      );
      expect(result.status).toBe('PRIVATE_OR_EMPTY');
      expect(usersRepository.update).not.toHaveBeenCalled();
    });

    it('returns UNAVAILABLE when Steam fails', async () => {
      usersRepository.findOne.mockResolvedValue(friend());
      steamApiService.getOwnedGames.mockRejectedValue(
        new SteamApiError('Steam is temporarily unavailable'),
      );

      const result = await service.getFriendStats(
        USER_ID,
        FRIEND_ID,
        friendQuery(),
      );

      expect(result).toMatchObject({
        status: 'UNAVAILABLE',
        profileUrl: `https://steamcommunity.com/profiles/${FRIEND_STEAM_ID}`,
        cached: false,
        message: expect.stringContaining('temporarily unavailable') as string,
      });
      expect(redisService.trySet).not.toHaveBeenCalled();
    });
  });
});
