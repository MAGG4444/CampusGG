import { ConfigService } from '@nestjs/config';

import { SteamApiError } from './steam-api.error';
import { SteamApiService } from './steam-api.service';

const STEAM_ID = '76561198000000000';

function createConfig(apiKey = 'test-key'): ConfigService {
  return new ConfigService({ STEAM_API_KEY: apiKey });
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('SteamApiService', () => {
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchMock.mockRestore();
  });

  it('fails fast when the API key is missing', async () => {
    const service = new SteamApiService(createConfig(''));

    await expect(service.getOwnedGames(STEAM_ID)).rejects.toBeInstanceOf(
      SteamApiError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns PRIVATE_OR_EMPTY when Steam omits the games array', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ response: {} }));
    const service = new SteamApiService(createConfig());

    await expect(service.getOwnedGames(STEAM_ID)).resolves.toEqual({
      status: 'PRIVATE_OR_EMPTY',
      gameCount: null,
      topGames: [],
      cs2: null,
      dota2: null,
    });
  });

  it('treats an empty games array as PRIVATE_OR_EMPTY', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ response: { game_count: 0, games: [] } }),
    );
    const service = new SteamApiService(createConfig());

    await expect(service.getOwnedGames(STEAM_ID)).resolves.toMatchObject({
      status: 'PRIVATE_OR_EMPTY',
      gameCount: 0,
    });
  });

  it('sorts games, extracts CS2 and Dota 2, and builds icon URLs', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        response: {
          game_count: 5,
          games: [
            {
              appid: 730,
              name: 'Counter-Strike 2',
              playtime_forever: 7260,
              playtime_2weeks: 120,
              img_icon_url: 'cs2icon',
            },
            {
              appid: 570,
              name: 'Dota 2',
              playtime_forever: 120,
              img_icon_url: '',
            },
            {
              appid: 440,
              name: 'Team Fortress 2',
              playtime_forever: 600,
              playtime_2weeks: 0,
              img_icon_url: 'tf2icon',
            },
            {
              appid: 999,
              playtime_forever: 60,
            },
            {
              appid: 123,
              name: 'Never Played',
              playtime_forever: 0,
            },
          ],
        },
      }),
    );

    const service = new SteamApiService(createConfig());
    const result = await service.getOwnedGames(STEAM_ID);

    expect(result.status).toBe('OK');
    expect(result.gameCount).toBe(5);
    expect(result.topGames.map((game) => game.appId)).toEqual([
      730, 440, 570, 999,
    ]);
    expect(result.topGames[0]).toMatchObject({
      appId: 730,
      name: 'Counter-Strike 2',
      playtimeForeverMinutes: 7260,
      playtimeForeverHours: 121,
      playtime2WeeksMinutes: 120,
      playtime2WeeksHours: 2,
      iconUrl:
        'https://media.steampowered.com/steamcommunity/public/images/apps/730/cs2icon.jpg',
    });
    expect(result.topGames[2]).toMatchObject({
      appId: 570,
      playtimeForeverHours: 2,
      iconUrl: null,
    });
    expect(result.topGames[3]).toMatchObject({
      appId: 999,
      name: 'App 999',
    });
    expect(result.cs2?.appId).toBe(730);
    expect(result.dota2?.appId).toBe(570);

    const [requestUrl, options] = fetchMock.mock.calls[0] as [URL, RequestInit];
    const parsed = new URL(requestUrl.toString());
    expect(parsed.pathname).toBe('/IPlayerService/GetOwnedGames/v1/');
    expect(parsed.searchParams.get('key')).toBe('test-key');
    expect(parsed.searchParams.get('steamid')).toBe(STEAM_ID);
    expect(parsed.searchParams.get('include_appinfo')).toBe('1');
    expect(parsed.searchParams.get('include_played_free_games')).toBe('1');
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('maps non-2xx Steam responses to SteamApiError', async () => {
    fetchMock.mockResolvedValue(new Response('Forbidden', { status: 403 }));
    const service = new SteamApiService(createConfig());

    await expect(service.getOwnedGames(STEAM_ID)).rejects.toThrow(
      'Steam returned HTTP 403',
    );
  });

  it('maps network failures to SteamApiError', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const service = new SteamApiService(createConfig());

    await expect(service.getOwnedGames(STEAM_ID)).rejects.toBeInstanceOf(
      SteamApiError,
    );
  });

  it('combines the shared current game with up to five recently played games', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          response: {
            players: [
              {
                steamid: STEAM_ID,
                communityvisibilitystate: 3,
                gameid: '413150',
                gameextrainfo: ' Stardew Valley ',
              },
            ],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          response: {
            total_count: 6,
            games: Array.from({ length: 6 }, (_, i) => ({
              appid: i + 1,
              playtime_2weeks: 120,
            })),
          },
        }),
      );
    const result = await new SteamApiService(createConfig()).getActivity(
      STEAM_ID,
    );
    const urls = fetchMock.mock.calls.map(([url]) => url as URL);
    expect(urls[0].pathname).toBe('/ISteamUser/GetPlayerSummaries/v2/');
    expect(urls[0].searchParams.get('steamids')).toBe(STEAM_ID);
    expect(urls[1].pathname).toBe('/IPlayerService/GetRecentlyPlayedGames/v1/');
    expect(urls[1].searchParams.get('steamid')).toBe(STEAM_ID);
    expect(urls[1].searchParams.get('count')).toBe('5');
    expect(result.presenceStatus).toBe('VISIBLE');
    expect(result.currentGame).toEqual({
      name: 'Stardew Valley',
      appId: 413150,
    });
    expect(result.recentGames).toHaveLength(5);
    expect(result.recentGames?.[0]).toMatchObject({
      appId: 1,
      playtime2WeeksHours: 2,
    });
  });

  it('keeps non-Steam shortcut names without exposing a game ID for achievements', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          response: {
            players: [
              {
                steamid: STEAM_ID,
                communityvisibilitystate: 3,
                gameid: '98765432100000000',
                gameextrainfo: 'My game',
              },
            ],
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ response: {} }));
    const result = await new SteamApiService(createConfig()).getActivity(
      STEAM_ID,
    );
    expect(result.currentGame?.name).toBe('My game');
    expect(result.currentGame?.appId).toBeUndefined();
  });

  it('preserves visible presence when recent activity cannot be read', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          response: {
            players: [
              {
                steamid: STEAM_ID,
                communityvisibilitystate: 3,
              },
            ],
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ response: {} }));
    await expect(
      new SteamApiService(createConfig()).getActivity(STEAM_ID),
    ).resolves.toEqual({
      presenceStatus: 'VISIBLE',
      currentGame: null,
      recentGames: null,
    });
  });

  it('keeps an explicitly empty recent list when presence is unavailable', async () => {
    fetchMock
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(jsonResponse({ response: { total_count: 0 } }));
    await expect(
      new SteamApiService(createConfig()).getActivity(STEAM_ID),
    ).resolves.toEqual({
      presenceStatus: 'UNAVAILABLE',
      currentGame: null,
      recentGames: [],
    });
  });

  it('does not treat another Steam account or a private profile as visible', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          response: {
            players: [
              {
                steamid: 'different',
                communityvisibilitystate: 3,
                gameextrainfo: 'Another game',
              },
              { steamid: STEAM_ID, communityvisibilitystate: 1 },
            ],
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ response: {} }));
    await expect(
      new SteamApiService(createConfig()).getActivity(STEAM_ID),
    ).resolves.toEqual({
      presenceStatus: 'UNAVAILABLE',
      currentGame: null,
      recentGames: null,
    });
  });

  it('counts all achievements and returns the newest three unlocked names', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        playerstats: {
          success: true,
          steamID: STEAM_ID,
          achievements: [
            { apiname: 'hidden', achieved: 0 },
            { apiname: 'noDate', achieved: 1, unlocktime: 0 },
            { apiname: 'third', achieved: 1, unlocktime: 100 },
            {
              apiname: 'first',
              name: ' First Place ',
              achieved: 1,
              unlocktime: 300,
            },
            { apiname: 'second', achieved: 1, unlocktime: 200 },
          ],
        },
      }),
    );
    const result = await new SteamApiService(
      createConfig(),
    ).getGameAchievements(STEAM_ID, 440);
    const [url] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe('/ISteamUserStats/GetPlayerAchievements/v1/');
    expect(url.searchParams.get('appid')).toBe('440');
    expect(url.searchParams.get('l')).toBe('english');
    expect(result).toEqual({
      status: 'OK',
      total: 5,
      unlocked: 4,
      recent: [
        { name: 'First Place', unlockedAt: new Date(300000).toISOString() },
        { name: 'second', unlockedAt: new Date(200000).toISOString() },
        { name: 'third', unlockedAt: new Date(100000).toISOString() },
      ],
    });
  });

  it('keeps a missing unlock time distinct from the Unix epoch', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        playerstats: {
          success: true,
          achievements: [{ apiname: 'winner', name: 'Winner', achieved: 1 }],
        },
      }),
    );
    await expect(
      new SteamApiService(createConfig()).getGameAchievements(STEAM_ID, 440),
    ).resolves.toMatchObject({
      status: 'OK',
      recent: [{ name: 'Winner', unlockedAt: null }],
    });
  });

  it.each([
    [
      200,
      { success: true, achievements: [{ apiname: 'locked', achieved: 0 }] },
      'OK',
    ],
    [200, { success: true, achievements: [] }, 'UNSUPPORTED'],
    [
      400,
      { success: false, error: 'Requested app has no stats' },
      'UNSUPPORTED',
    ],
    [403, { success: false, error: 'Profile is not public' }, 'UNAVAILABLE'],
    [200, { success: false }, 'UNAVAILABLE'],
    [
      200,
      { success: true, steamID: 'different', achievements: [] },
      'UNAVAILABLE',
    ],
  ])(
    'maps Steam achievement response %i %j to %s',
    async (status, playerstats, expected) => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ playerstats }), { status }),
      );
      await expect(
        new SteamApiService(createConfig()).getGameAchievements(STEAM_ID, 440),
      ).resolves.toMatchObject({ status: expected, unlocked: 0, recent: [] });
    },
  );
});
