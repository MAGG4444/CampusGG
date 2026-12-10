import type { SteamGameDto } from './steam-stats.dto';

export interface SteamActivity {
  presenceStatus: 'VISIBLE' | 'UNAVAILABLE';
  currentGame: { name: string; appId?: number } | null;
  recentGames: SteamGameDto[] | null;
}

export interface SteamGameAchievements {
  status: 'OK' | 'UNAVAILABLE' | 'UNSUPPORTED';
  unlocked: number;
  total: number;
  recent: { name: string; unlockedAt: string | null }[];
}
