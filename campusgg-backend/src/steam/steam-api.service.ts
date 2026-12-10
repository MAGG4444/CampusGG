import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  SteamActivity,
  SteamGameAchievements,
} from './dto/steam-activity.dto';
import type { SteamGameDto, SteamStatsSnapshot } from './dto/steam-stats.dto';
import { SteamApiError } from './steam-api.error';

const STEAM_API_BASE = 'https://api.steampowered.com';
const TOP_GAMES_CACHE_LIMIT = 50;
const RECENT_GAMES_LIMIT = 5;
const RECENT_ACHIEVEMENTS_LIMIT = 3;
const CS2_APP_ID = 730;
const DOTA2_APP_ID = 570;

interface SteamOwnedGamesResponse {
  response?: {
    game_count?: unknown;
    games?: unknown;
  };
}

interface SteamPlayerSummary {
  steamid: string;
  communityvisibilitystate?: number;
  gameextrainfo?: string;
  gameid?: string;
}

interface SteamPlayerStats {
  steamID?: string;
  success?: boolean;
  error?: string;
  achievements?: {
    apiname: string;
    name?: string;
    achieved: number;
    unlocktime?: number;
  }[];
}

interface RawSteamGame {
  appid: number;
  name?: unknown;
  playtime_2weeks?: unknown;
  playtime_forever?: unknown;
  img_icon_url?: unknown;
}

@Injectable()
export class SteamApiService {
  constructor(private readonly config: ConfigService) {}

  private async request<T>(
    path: string,
    params: Record<string, string>,
    readErrorStatus?: number,
  ): Promise<T> {
    const apiKey = this.config.get<string>('STEAM_API_KEY')?.trim();

    if (!apiKey) {
      throw new SteamApiError('Steam integration is not configured');
    }

    const url = new URL(path, STEAM_API_BASE);
    url.search = new URLSearchParams({
      key: apiKey,
      ...params,
      format: 'json',
    }).toString();

    let response: Response;

    try {
      response = await fetch(url, {
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new SteamApiError('Steam is temporarily unavailable');
    }

    if (!response.ok && response.status !== readErrorStatus) {
      throw new SteamApiError(`Steam returned HTTP ${response.status}`);
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new SteamApiError('Steam returned an invalid response');
    }
  }

  async getOwnedGames(steamId: string): Promise<SteamStatsSnapshot> {
    const data = await this.request<SteamOwnedGamesResponse>(
      '/IPlayerService/GetOwnedGames/v1/',
      {
        steamid: steamId,
        include_appinfo: '1',
        include_played_free_games: '1',
      },
    );
    const steamResponse = data?.response;

    if (
      !steamResponse ||
      !Array.isArray(steamResponse.games) ||
      steamResponse.games.length === 0
    ) {
      return {
        status: 'PRIVATE_OR_EMPTY',
        gameCount: this.toGameCount(steamResponse?.game_count),
        topGames: [],
        cs2: null,
        dota2: null,
      };
    }

    const games = steamResponse.games
      .filter((game): game is RawSteamGame => this.isRawSteamGame(game))
      .map((game) => this.toSteamGame(game));

    if (games.length === 0) {
      return {
        status: 'PRIVATE_OR_EMPTY',
        gameCount: this.toGameCount(steamResponse.game_count),
        topGames: [],
        cs2: null,
        dota2: null,
      };
    }

    const played = games
      .filter((game) => game.playtimeForeverMinutes > 0)
      .sort(
        (a, b) =>
          b.playtimeForeverMinutes - a.playtimeForeverMinutes ||
          a.name.localeCompare(b.name),
      );

    return {
      status: 'OK',
      gameCount: this.toGameCount(steamResponse.game_count) ?? games.length,
      topGames: played.slice(0, TOP_GAMES_CACHE_LIMIT),
      cs2: games.find((game) => game.appId === CS2_APP_ID) ?? null,
      dota2: games.find((game) => game.appId === DOTA2_APP_ID) ?? null,
    };
  }

  async getActivity(steamId: string): Promise<SteamActivity> {
    const [presence, recentGames] = await Promise.all([
      this.getPresence(steamId).catch(() => null),
      this.getRecentGames(steamId).catch(() => null),
    ]);

    return {
      presenceStatus: presence ? 'VISIBLE' : 'UNAVAILABLE',
      currentGame: presence?.currentGame ?? null,
      recentGames,
    };
  }

  private async getPresence(steamId: string) {
    const data = await this.request<{
      response?: { players?: SteamPlayerSummary[] };
    }>('/ISteamUser/GetPlayerSummaries/v2/', { steamids: steamId });
    const player = data?.response?.players?.find(
      (entry) => entry?.steamid === steamId,
    );
    if (player?.communityvisibilitystate !== 3) return null;

    const numericId = /^[1-9]\d{0,9}$/.test(player.gameid ?? '')
      ? Number(player.gameid)
      : 0;
    const appId =
      numericId > 0 && numericId <= 0xffffffff ? numericId : undefined;
    const name =
      player.gameextrainfo?.trim() || (appId ? `App ${appId}` : null);
    return { currentGame: name ? { name, appId } : null };
  }

  private async getRecentGames(
    steamId: string,
  ): Promise<SteamGameDto[] | null> {
    const { response } = await this.request<{
      response?: { total_count?: number; games?: unknown[] };
    }>('/IPlayerService/GetRecentlyPlayedGames/v1/', {
      steamid: steamId,
      count: String(RECENT_GAMES_LIMIT),
    });

    if (!Array.isArray(response?.games)) {
      return response?.total_count === 0 ? [] : null;
    }
    if (!response.games.every((game) => this.isRawSteamGame(game))) return null;
    return response.games
      .slice(0, RECENT_GAMES_LIMIT)
      .map((game) => this.toSteamGame(game));
  }

  async getGameAchievements(
    steamId: string,
    appId: number,
  ): Promise<SteamGameAchievements> {
    const unavailable: SteamGameAchievements = {
      status: 'UNAVAILABLE',
      unlocked: 0,
      total: 0,
      recent: [],
    };
    const data = await this.request<{ playerstats?: SteamPlayerStats }>(
      '/ISteamUserStats/GetPlayerAchievements/v1/',
      { steamid: steamId, appid: String(appId), l: 'english' },
      400,
    ).catch(() => null);
    const stats = data?.playerstats;
    if (!stats || (stats.steamID && stats.steamID !== steamId))
      return unavailable;
    if (stats.success !== true) {
      return /^(?:requested app has no stats|(?:this )?game has no achievements)\.?$/i.test(
        stats.error ?? '',
      )
        ? { ...unavailable, status: 'UNSUPPORTED' }
        : unavailable;
    }
    if (!Array.isArray(stats.achievements)) return unavailable;
    if (!stats.achievements.length)
      return { ...unavailable, status: 'UNSUPPORTED' };

    const unlocked: SteamGameAchievements['recent'] = [];
    for (const achievement of stats.achievements) {
      if (
        typeof achievement?.apiname !== 'string' ||
        !achievement.apiname.trim() ||
        ![0, 1].includes(achievement.achieved)
      )
        return unavailable;
      if (!achievement.achieved) continue;
      const timestamp = achievement.unlocktime;
      unlocked.push({
        name:
          (typeof achievement.name === 'string' && achievement.name.trim()) ||
          achievement.apiname,
        unlockedAt:
          typeof timestamp === 'number' &&
          timestamp > 0 &&
          timestamp <= 0xffffffff
            ? new Date(timestamp * 1000).toISOString()
            : null,
      });
    }

    return {
      status: 'OK',
      total: stats.achievements.length,
      unlocked: unlocked.length,
      recent: unlocked
        .sort((a, b) => (b.unlockedAt ?? '').localeCompare(a.unlockedAt ?? ''))
        .slice(0, RECENT_ACHIEVEMENTS_LIMIT),
    };
  }

  private isRawSteamGame(value: unknown): value is RawSteamGame {
    if (typeof value !== 'object' || value === null) return false;

    const game = value as Record<string, unknown>;

    return (
      typeof game.appid === 'number' &&
      Number.isInteger(game.appid) &&
      game.appid > 0
    );
  }

  private toSteamGame(game: RawSteamGame): SteamGameDto {
    const playtimeForeverMinutes = this.toNonNegativeMinutes(
      game.playtime_forever,
    );
    const playtime2WeeksMinutes = this.toNonNegativeMinutes(
      game.playtime_2weeks,
    );
    const iconHash =
      typeof game.img_icon_url === 'string' ? game.img_icon_url.trim() : '';
    const name =
      typeof game.name === 'string' && game.name.trim()
        ? game.name.trim()
        : `App ${game.appid}`;

    return {
      appId: game.appid,
      name,
      playtimeForeverMinutes,
      playtimeForeverHours: this.minutesToHours(playtimeForeverMinutes),
      playtime2WeeksMinutes,
      playtime2WeeksHours: this.minutesToHours(playtime2WeeksMinutes),
      iconUrl: iconHash
        ? `https://media.steampowered.com/steamcommunity/public/images/apps/${game.appid}/${iconHash}.jpg`
        : null,
    };
  }

  private toNonNegativeMinutes(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0
      ? Math.floor(value)
      : 0;
  }

  private minutesToHours(minutes: number): number {
    return Math.round((minutes / 60) * 10) / 10;
  }

  private toGameCount(value: unknown): number | null {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0
      ? value
      : null;
  }
}
