import {
  BadRequestException,
  Body,
  Controller,
  HttpException,
  HttpStatus,
  Post,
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
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity';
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
  private readonly cache = new Map<string, { expires: number; stats: Stats }>();
  private readonly pending = new Map<string, Promise<Stats>>();
  private readonly attempts = new Map<string, number>();
  private readonly reservations: number[] = [];
  private retryAfter = 0;
  constructor(
    private readonly config: ConfigService,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  async canAccess(id?: string): Promise<boolean> {
    if (this.config.get<string>('RIOT_ENABLED') !== 'true' || !id) {
      return false;
    }

    return this.users.existsBy({
      id,
      eduVerified: true,
    });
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
      if (response.status === 429) {
        throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
      }
      if (response.status === 404) throw new NotFoundException(message);
      throw new ServiceUnavailableException(message);
    }
    return (await response.json()) as T;
  }

  private async load(riotId: string): Promise<Stats> {
    const delimiter = riotId.lastIndexOf('#');
    const name = encodeURIComponent(riotId.slice(0, delimiter));
    const tag = encodeURIComponent(riotId.slice(delimiter + 1));
    const account = await this.get<Account>(
      'americas',
      `/riot/account/v1/accounts/by-riot-id/${name}/${tag}`,
    );
    const puuid = encodeURIComponent(account.puuid);
    let ranks: Rank[] = [];
    try {
      ranks = await this.get<Rank[]>(
        'na1',
        `/lol/league/v4/entries/by-puuid/${puuid}`,
      );
    } catch (error: unknown) {
      if (!(error instanceof NotFoundException)) throw error;
    }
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
    } catch (error: unknown) {
      if (error instanceof HttpException && error.getStatus() === 429) throw error;
      if (error instanceof ServiceUnavailableException) throw error;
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

  async stats(raw: unknown, userId: string): Promise<Stats> {
    if (typeof raw !== 'string') throw new BadRequestException('Enter a Riot ID in Name#TAG format.');
    const parts = raw.trim().split('#');
    const name = parts[0]?.trim() ?? '';
    const tag = parts[1]?.trim() ?? '';
    if (parts.length !== 2 || name.length < 3 || name.length > 16 ||
        !/^[\p{L}\p{N}\p{M} _.-]+$/u.test(name) || !/^[a-zA-Z0-9]{3,5}$/.test(tag)) {
      throw new BadRequestException('Enter a valid Riot ID (Name#TAG).');
    }
    const riotId = `${name}#${tag}`;
    const cacheKey = riotId.toLowerCase();
    const now = Date.now();
    for (const [key, entry] of this.cache) if (entry.expires <= now) this.cache.delete(key);
    for (const [key, expiry] of this.attempts) if (expiry <= now) this.attempts.delete(key);
    const cached = this.cache.get(cacheKey);
    if (cached) return cached.stats;
    const pending = this.pending.get(cacheKey);
    if (pending) return pending;
    if (now < this.retryAfter) {
      throw new HttpException('Riot rate limit reached. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (this.attempts.has(userId)) {
      throw new HttpException('Please wait 10 seconds before another lookup.', HttpStatus.TOO_MANY_REQUESTS);
    }
    // A full lookup uses at most eight calls. Reserve all eight conservatively.
    // Nine lookups per rolling two minutes leave headroom on a development key.
    while (this.reservations.length && this.reservations[0] <= now - 120_000) this.reservations.shift();
    if (this.pending.size >= 1 || this.reservations.length >= 9) {
      throw new HttpException('Demo lookup is busy. Try again shortly.', HttpStatus.TOO_MANY_REQUESTS);
    }
    this.reservations.push(now);
    this.attempts.set(userId, now + 10_000);
    const job = this.load(riotId)
      .then(stats => {
        if (this.cache.size >= 128) {
          const oldest = this.cache.keys().next().value;
          if (oldest !== undefined) this.cache.delete(oldest);
        }
        this.cache.set(cacheKey, { expires: Date.now() + (stats.matchHistoryAvailable ? 300_000 : 30_000), stats });
        return stats;
      })
      .finally(() => { this.pending.delete(cacheKey); });
    this.pending.set(cacheKey, job);
    return job;
  }
}

@Controller('api/riot-demo')
@UseGuards(JwtAuthGuard)
class RiotDemoController {
  constructor(private readonly riot: RiotDemoService) {}

  @Get('access')
  @Header('Cache-Control', 'private, no-store')
  async access(@Req() request: AuthenticatedRequest) {
    return { enabled: await this.riot.canAccess(request.user?.id) };
  }

  @Post('stats')
  @Header('Cache-Control', 'private, no-store')
  async stats(@Req() request: AuthenticatedRequest, @Body('riotId') riotId: unknown) {
    const userId = request.user?.id;
    if (!userId || !(await this.riot.canAccess(userId))) throw new NotFoundException();
    return this.riot.stats(riotId, userId);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [RiotDemoController],
  providers: [RiotDemoService],
})
export class RiotDemoModule {}
