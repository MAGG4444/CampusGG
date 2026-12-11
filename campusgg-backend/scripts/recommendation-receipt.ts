/**
 * Recommendation receipt.
 *
 * Prints the full scoring breakdown behind the recommendation cards so the
 * ranking can be shown and audited, not just asserted. Read-only: it never
 * writes to the database.
 *
 *   npm run receipt -- --viewer=you@purdue.edu --game=CS2
 *   npm run receipt -- --viewer=you@purdue.edu --game=CS2 --json
 *
 * The viewer must already exist and have a gaming profile for the game, the
 * same preconditions the recommendations endpoint enforces.
 */

import { Pool } from 'pg';

import { gameMatchKeys } from '../src/common/games.config';
import {
  isExplorationLobby,
  rankLobbyRecommendations,
  scoreLobby,
  type LobbyCandidate,
  type RecommendationViewer,
} from '../src/recommendations/lobby-scorer';
import {
  LOBBY_RECOMMENDATION_LIMIT,
  LOBBY_RECOMMENDATION_MIN_SCORE,
  LOBBY_RECOMMENDATION_WEIGHTS,
  LOBBY_STALE_HOURS,
  MAX_RECOMMENDATION_CANDIDATES,
} from '../src/recommendations/recommendation.config';

const WEIGHT_LABELS = [
  ['skill', LOBBY_RECOMMENDATION_WEIGHTS.skillFit],
  ['role', LOBBY_RECOMMENDATION_WEIGHTS.roleFit],
  ['campus', LOBBY_RECOMMENDATION_WEIGHTS.campusFit],
  ['occ', LOBBY_RECOMMENDATION_WEIGHTS.occupancy],
  ['fresh', LOBBY_RECOMMENDATION_WEIGHTS.freshness],
] as const;

interface ReceiptOptions {
  viewer?: string;
  game?: string;
  limit: number;
  json: boolean;
  nowMs?: number;
}

function parseArgs(argv: string[]): ReceiptOptions {
  const read = (name: string): string | undefined => {
    const prefix = `--${name}=`;
    const match = argv.find((arg) => arg.startsWith(prefix));
    return match?.slice(prefix.length);
  };
  const limit = Number(read('limit') ?? LOBBY_RECOMMENDATION_LIMIT);
  const nowArg = read('now');
  const nowMs = nowArg ? Date.parse(nowArg) : undefined;
  if (nowArg && !Number.isFinite(nowMs)) {
    throw new Error(`--now must be an ISO timestamp, received ${nowArg}.`);
  }
  return {
    viewer: read('viewer') ?? process.env.DEMO_VIEWER_EMAIL?.trim(),
    game: read('game'),
    limit: Number.isInteger(limit) && limit > 0 ? limit : 3,
    json: argv.includes('--json'),
    nowMs,
  };
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function resolveViewer(email?: string) {
  if (email) {
    const { rows } = await pool.query(
      `select id, email, username, gaming_profiles
         from users
        where lower(email) = lower($1)`,
      [email],
    );
    if (rows.length === 0) {
      throw new Error(`No account matches ${email}.`);
    }
    if (rows.length > 1) {
      throw new Error(`${email} matches more than one account.`);
    }
    return rows[0];
  }

  const { rows } = await pool.query(
    `select id, email, username, gaming_profiles
       from users
      where jsonb_array_length(gaming_profiles) > 0
        and username not like 'demo_%'
      order by jsonb_array_length(gaming_profiles) desc
      limit 1`,
  );
  if (rows.length === 0) {
    throw new Error(
      'No viewer found. Pass --viewer=<email> or set DEMO_VIEWER_EMAIL.',
    );
  }
  return rows[0];
}

interface LobbyRow {
  id: string;
  lobby_name: string;
  subtitle: string | null;
  details: string;
  tags: string[] | null;
  game: string | null;
  skill_level: string | null;
  needed_roles: string[] | null;
  participant_limit: number | null;
  visibility: string;
  created_at: Date;
  updated_at: Date;
  host_id: string;
  host_username: string;
  host_email: string;
  host_profiles: unknown;
  member_count: number;
}

async function loadCandidates(
  viewerId: string,
  game?: string,
): Promise<LobbyCandidate[]> {
  const keys = game ? gameMatchKeys(game) : [];
  if (game && keys.length === 0) return [];

  const params: unknown[] = [viewerId, LOBBY_STALE_HOURS];
  let gameClause = '';
  if (keys.length > 0) {
    params.push(keys);
    gameClause = `and lower(l.game) = any($${params.length}::text[])`;
  }

  const { rows } = await pool.query<LobbyRow>(
    `select l.id, l.lobby_name, l.subtitle, l.details, l.tags, l.game,
            l.skill_level, l.needed_roles, l.participant_limit, l.visibility,
            l.created_at, l.updated_at,
            h.id as host_id, h.username as host_username, h.email as host_email,
            h.gaming_profiles as host_profiles,
            (select count(*)::int from lobby_members m where m.lobby_id = l.id)
              as member_count
       from lobbies l
       join users h on h.id = l.host_id
      where l.visibility = 'public'
        and l.updated_at >= now() - ($2::int * interval '1 hour')
        and not exists (
              select 1 from lobby_members mine
               where mine.lobby_id = l.id and mine.user_id = $1)
        ${gameClause}
      order by l.updated_at desc
      limit ${MAX_RECOMMENDATION_CANDIDATES}`,
    params,
  );

  return rows.map((row) => ({
    id: row.id,
    lobbyName: row.lobby_name,
    subtitle: row.subtitle,
    details: row.details,
    tags: row.tags ?? [],
    game: row.game,
    skillLevel: row.skill_level,
    neededRoles: row.needed_roles ?? [],
    participantLimit: row.participant_limit,
    visibility: row.visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    host: {
      id: row.host_id,
      username: row.host_username,
      email: row.host_email,
      gamingProfiles: row.host_profiles,
    },
    memberCount: row.member_count,
  })) as unknown as LobbyCandidate[];
}

function pad(value: string, width: number): string {
  return value.length >= width ? value.slice(0, width) : value.padEnd(width);
}

function padStart(value: string, width: number): string {
  return value.length >= width ? value : value.padStart(width);
}

function flat(text: string): string {
  return text.replace(/—/g, '-');
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const viewerRow = await resolveViewer(options.viewer);
  const profiles = Array.isArray(viewerRow.gaming_profiles)
    ? viewerRow.gaming_profiles
    : [];
  const viewer: RecommendationViewer = {
    email: viewerRow.email,
    gamingProfiles: profiles,
  };
  const game = options.game ?? profiles[0]?.game;

  if (!game) {
    throw new Error('Viewer has no gaming profile. Pass --game=<name>.');
  }
  if (!profiles.some((p: { game?: string }) => p.game === game)) {
    throw new Error(`Viewer has no profile for ${game}.`);
  }

  const candidates = await loadCandidates(viewerRow.id, game);
  const now = options.nowMs ?? Date.now();
  const scored = candidates
    .map((lobby) => scoreLobby(lobby, viewer, now))
    .sort((a, b) => b.score - a.score);
  const ranked = rankLobbyRecommendations(candidates, viewer, {
    game,
    limit: options.limit,
    now,
  });
  const cardSlot = new Map(
    ranked.map((item, index) => [item.lobby.id, index + 1]),
  );

  const domain = String(viewerRow.email).split('@')[1] ?? '';
  const profile = profiles.find(
    (p: { game?: string }) => p.game === game,
  ) as
    | { preferredRoles?: string[]; experienceLevel?: string }
    | undefined;

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          viewer: {
            username: viewerRow.username,
            campusDomain: domain,
            game,
            roles: profile?.preferredRoles ?? [],
            experienceLevel: profile?.experienceLevel ?? null,
          },
          weights: LOBBY_RECOMMENDATION_WEIGHTS,
          minScore: LOBBY_RECOMMENDATION_MIN_SCORE,
          limit: options.limit,
          asOf: new Date(now).toISOString(),
          candidates: scored.length,
          rows: scored.map((item) => {
            const card = ranked.find(
              (entry) => entry.lobby.id === item.lobby.id,
            );
            return {
              lobby: item.lobby.lobbyName,
              memberCount: item.lobby.memberCount,
              participantLimit: item.lobby.participantLimit,
              skillLevel: item.lobby.skillLevel,
              neededRoles: item.lobby.neededRoles ?? [],
              parts: item.parts,
              score: item.score,
              fit: item.fit,
              profileMatch: item.profileMatch,
              aboveCutoff: item.score >= LOBBY_RECOMMENDATION_MIN_SCORE,
              explorationEligible: isExplorationLobby(item.lobby, now),
              cardSlot: cardSlot.get(item.lobby.id) ?? null,
              exploration: card?.exploration ?? false,
              reasons: (card?.reasons ?? item.reasons).map(flat),
            };
          }),
        },
        null,
        2,
      ),
    );
    return;
  }

  const weights = WEIGHT_LABELS.map(
    ([label, weight]) => `${label} ${weight.toFixed(2)}`,
  ).join('  ');
  const roles = (profile?.preferredRoles ?? []).join('/');
  console.log('');
  console.log('CampusGG recommendation receipt');
  console.log(`  viewer   ${viewerRow.username} @${domain}`);
  console.log(`  profile  ${game}  ${roles || 'no roles'}  ${profile?.experienceLevel ?? 'unknown'}`);
  console.log(`  weights  ${weights}`);
  console.log(
    `  cutoff   ${LOBBY_RECOMMENDATION_MIN_SCORE.toFixed(3)}     ` +
      `limit ${options.limit}     candidates ${scored.length}`,
  );
  console.log(`  as of    ${new Date(now).toISOString()}`);
  console.log('');

  const header = [
    pad('#', 3),
    pad('Lobby', 26),
    pad('Occ', 6),
    padStart('Skill', 6),
    padStart('Role', 6),
    padStart('Camp', 6),
    padStart('Occ', 6),
    padStart('Fresh', 6),
    padStart('Score', 6),
    pad('Fit', 9),
    pad('Card', 5),
  ].join(' ');
  console.log(header);
  console.log('-'.repeat(header.length));

  scored.forEach((item, index) => {
    const limit = item.lobby.participantLimit;
    console.log(
      [
        pad(String(index + 1), 3),
        pad(flat(item.lobby.lobbyName), 26),
        pad(`${item.lobby.memberCount}/${limit ?? '-'}`, 6),
        padStart(item.parts.skillFit.toFixed(3), 6),
        padStart(item.parts.roleFit.toFixed(3), 6),
        padStart(item.parts.campusFit.toFixed(3), 6),
        padStart(item.parts.occupancy.toFixed(3), 6),
        padStart(item.parts.freshness.toFixed(3), 6),
        padStart(item.score.toFixed(3), 6),
        pad(flat(item.fit), 9),
        pad(cardSlot.has(item.lobby.id) ? `#${cardSlot.get(item.lobby.id)}` : '-', 5),
      ].join(' '),
    );
    if (item.score < LOBBY_RECOMMENDATION_MIN_SCORE) {
      console.log(
        `${' '.repeat(4)}^ below the ${LOBBY_RECOMMENDATION_MIN_SCORE.toFixed(2)} cutoff - not returnable`,
      );
    }
  });

  console.log('');
  for (const item of ranked) {
    console.log(`card #${cardSlot.get(item.lobby.id)}  ${flat(item.lobby.lobbyName)}`);
    console.log(`        ${item.reasons.map(flat).join(' · ')}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(() => pool.end());
