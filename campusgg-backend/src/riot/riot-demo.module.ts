import {
  Controller,
  Get,
  Header,
  Injectable,
  Module,
  NotFoundException,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';

type Account = { puuid: string; gameName: string; tagLine: string };
type Rank = {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
};
type Participant = {
  puuid: string;
  championName: string;
  kills: number;
  deaths: number;
  assists: number;
  win: boolean;
};
type Match = { info: { participants: Participant[]; gameMode: string } };
type Stats = {
  riotId: string;
  ranks: Rank[];
  matches: {
    id: string;
    champion: string;
    kills: number;
    deaths: number;
    assists: number;
    win: boolean;
    mode: string;
  }[];
  fetchedAt: string;
  matchHistoryAvailable: boolean;
};

@Injectable()
class RiotDemoService {
  private cached?: { expires: number; stats: Stats };
  private pending?: Promise<Stats>;
  private retryAfter = 0;
  constructor(private readonly config: ConfigService) {}

  canAccess(id?: string): boolean {
    return this.config.get<string>('RIOT_ENABLED') === 'true' && Boolean(id);
  }

  private async get<T>(host: 'americas' | 'na1', path: string): Promise<T> {
    const key = this.config.get<string>('RIOT_API_KEY')?.trim();
    if (!key)
      throw new ServiceUnavailableException(
        'Riot development key is not configured.',
      );
    let response: Response;
    try {
      response = await fetch(`https://${host}.api.riotgames.com${path}`, {
        headers: {
          'X-Riot-Token': key,
          'User-Agent': 'CampusGG-Development/1.0',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new ServiceUnavailableException('Riot is temporarily unreachable.');
    }
    if (!response.ok) {
      if (response.status === 429) {
        const seconds = Number(response.headers.get('Retry-After') ?? 60);
        this.retryAfter =
          Date.now() +
          (Number.isFinite(seconds) && seconds > 0 ? seconds : 60) * 1000;
      }
      const message =
        response.status === 401 || response.status === 403
          ? 'Riot key expired, invalid, or access denied.'
          : response.status === 404
            ? 'Riot account or game data was not found.'
            : response.status === 429
              ? 'Riot rate limit reached. Try again later.'
              : 'Riot is temporarily unavailable.';
      throw new ServiceUnavailableException(message);
    }
    return (await response.json()) as T;
  }

  private async load(): Promise<Stats> {
    const riotId = this.config.get<string>('RIOT_DEMO_ID')?.trim() ?? '';
    const delimiter = riotId.lastIndexOf('#');
    if (delimiter <= 0 || delimiter === riotId.length - 1) {
      throw new ServiceUnavailableException(
        'Riot demo account is not configured.',
      );
    }
    const name = encodeURIComponent(riotId.slice(0, delimiter));
    const tag = encodeURIComponent(riotId.slice(delimiter + 1));
    const account = await this.get<Account>(
      'americas',
      `/riot/account/v1/accounts/by-riot-id/${name}/${tag}`,
    );
    const puuid = encodeURIComponent(account.puuid);
    const ranks = await this.get<Rank[]>(
      'na1',
      `/lol/league/v4/entries/by-puuid/${puuid}`,
    );
    const matches: Stats['matches'] = [];
    let matchHistoryAvailable = true;
    try {
      const ids = await this.get<string[]>(
        'americas',
        `/lol/match/v5/matches/by-puuid/${puuid}/ids?start=0&count=5`,
      );
      for (const id of ids.slice(0, 5)) {
        const match = await this.get<Match>(
          'americas',
          `/lol/match/v5/matches/${encodeURIComponent(id)}`,
        );
        const player = match.info.participants.find(
          (p) => p.puuid === account.puuid,
        );
        if (player)
          matches.push({
            id,
            champion: player.championName,
            kills: player.kills,
            deaths: player.deaths,
            assists: player.assists,
            win: player.win,
            mode: match.info.gameMode,
          });
      }
    } catch {
      matchHistoryAvailable = false;
    }
    return {
      riotId: `${account.gameName}#${account.tagLine}`,
      ranks: ranks.map((r) => ({
        queueType: r.queueType,
        tier: r.tier,
        rank: r.rank,
        leaguePoints: r.leaguePoints,
        wins: r.wins,
        losses: r.losses,
      })),
      matches,
      matchHistoryAvailable,
      fetchedAt: new Date().toISOString(),
    };
  }

  async stats(): Promise<Stats> {
    if (this.cached && this.cached.expires > Date.now())
      return this.cached.stats;
    if (this.pending) return this.pending;
    if (Date.now() < this.retryAfter)
      throw new ServiceUnavailableException(
        'Riot rate limit reached. Try again later.',
      );
    this.pending = this.load()
      .then((stats) => {
        this.cached = { expires: Date.now() + 120000, stats };
        return stats;
      })
      .catch((error: unknown) => {
        this.retryAfter = Math.max(this.retryAfter, Date.now() + 15000);
        throw error;
      })
      .finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }
}

@Controller('api/riot-demo')
@UseGuards(JwtAuthGuard)
class RiotDemoController {
  constructor(private readonly riot: RiotDemoService) {}

  @Get('access')
  @Header('Cache-Control', 'private, no-store')
  access(@Req() request: AuthenticatedRequest) {
    return { enabled: this.riot.canAccess(request.user?.id) };
  }

  @Get('stats')
  @Header('Cache-Control', 'private, no-store')
  stats(@Req() request: AuthenticatedRequest) {
    if (!this.riot.canAccess(request.user?.id)) throw new NotFoundException();
    return this.riot.stats();
  }
}

@Module({
  imports: [AuthModule],
  controllers: [RiotDemoController],
  providers: [RiotDemoService],
})
export class RiotDemoModule {}
