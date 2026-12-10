import {
  ConflictException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

// @nestjs/jwt ships as ESM, which this CommonJS Jest setup cannot load.
// The guard only needs verifyAsync, so a tiny double is enough.
jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));

import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../src/users/user.entity';

import { JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { LobbiesService } from '../src/lobbies/lobbies.service';
import { RecommendationsController } from '../src/recommendations/recommendations.controller';
import { RecommendationsService } from '../src/recommendations/recommendations.service';
import type { LobbyCandidate } from '../src/recommendations/lobby-scorer';
import type { SuggestedUserCandidate } from '../src/recommendations/user-scorer';
import { UsersService } from '../src/users/users.service';

type SuggestedUserBody = {
  user: {
    id: string;
    username: string;
    displayName: string;
    bio: string;
    campusDomain: string | null;
    game: string;
    experienceLevel: string | null;
    preferredRoles: string[];
  };
  score: number;
  fit: string;
  reasons: string[];
};

type LobbyItemBody = {
  lobby: {
    id: string;
    lobbyName: string;
    neededRoles: string[];
    memberCount: number;
    host: { id: string; username: string };
  };
  score: number;
  fit: string;
  reasons: string[];
  exploration: boolean;
};

type LobbyRecommendationsBody = {
  items: LobbyItemBody[];
  game?: string | null;
  needsProfile?: boolean;
};

type SuggestedUsersBody = {
  items: SuggestedUserBody[];
  game?: string | null;
  needsProfile?: boolean;
};

type QuickJoinBody = {
  lobbyId?: string;
  joined?: boolean;
  alreadyMember?: boolean;
  reasons?: string[];
  fallback?: string;
  prefill?: { game: string | null; neededRoles: string[] };
};

function bodyAs<T>(response: { body: unknown }): T {
  return response.body as T;
}

const viewer = {
  id: '9e5f51bd-3bc7-4af1-8c3d-38fbe47517dc',
  email: 'viewer@purdue.edu',
  gamingProfiles: [
    {
      game: 'CS2',
      preferredRoles: ['Support'],
      experienceLevel: 'Intermediate',
    },
  ],
};

function lobby(id: string, hostId: string): LobbyCandidate {
  return {
    id,
    lobbyName: `Lobby ${id}`,
    subtitle: null,
    details: 'Ranked grind',
    tags: ['ranked'],
    game: 'CS2',
    skillLevel: 'Intermediate',
    neededRoles: ['Support'],
    participantLimit: 5,
    visibility: 'public',
    createdAt: new Date('2026-11-01T00:00:00Z'),
    updatedAt: new Date('2026-11-01T00:00:00Z'),
    host: {
      id: hostId,
      username: `host-${hostId}`,
      email: `${hostId}@purdue.edu`,
      gamingProfiles: [],
    },
    memberCount: 2,
  } as unknown as LobbyCandidate;
}

function candidate(
  id: string,
  email: string,
  overrides: Partial<SuggestedUserCandidate> = {},
): SuggestedUserCandidate {
  return {
    id,
    username: `player-${id}`,
    displayName: `Player ${id}`,
    bio: 'Support main',
    email,
    gamingProfiles: [
      {
        game: 'CS2',
        preferredRoles: ['Support'],
        experienceLevel: 'Intermediate',
      },
    ],
    ...overrides,
  };
}

describe('Recommendations integration (e2e)', () => {
  let app: INestApplication<App>;
  let usersService: {
    findOne: jest.Mock<Promise<unknown>, [string]>;
    findRecommendationCandidates: jest.Mock<
      Promise<unknown[]>,
      [string, string]
    >;
  };
  let lobbiesService: {
    findCurrentLobbyId: jest.Mock<Promise<string | null>, [string]>;
    findRecommendationCandidates: jest.Mock<
      Promise<unknown[]>,
      [string, string]
    >;
    joinLobby: jest.Mock<Promise<void>, [string, string]>;
  };

  beforeEach(async () => {
    usersService = {
      findOne: jest.fn<Promise<unknown>, [string]>(),
      findRecommendationCandidates: jest.fn<
        Promise<unknown[]>,
        [string, string]
      >(),
    };
    lobbiesService = {
      findCurrentLobbyId: jest.fn<Promise<string | null>, [string]>(),
      findRecommendationCandidates: jest.fn<
        Promise<unknown[]>,
        [string, string]
      >(),
      joinLobby: jest.fn<Promise<void>, [string, string]>(),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [RecommendationsController],
      providers: [
        RecommendationsService,
        JwtAuthGuard,
        {
          provide: getRepositoryToken(User),
          useValue: { existsBy: jest.fn().mockResolvedValue(true) },
        },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: jest.fn((token: string) =>
              token === 'valid-token'
                ? Promise.resolve({ sub: viewer.id })
                : Promise.reject(new Error('invalid token')),
            ),
          },
        },
        { provide: UsersService, useValue: usersService },
        { provide: LobbiesService, useValue: lobbiesService },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  function get(path: string, token = 'valid-token') {
    return request(app.getHttpServer())
      .get(path)
      .set('Authorization', `Bearer ${token}`);
  }

  function quickJoin(body: Record<string, unknown>, token = 'valid-token') {
    return request(app.getHttpServer())
      .post('/recommendations/quick-join')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  it('rejects a request without a bearer token before reaching the service', async () => {
    const response = await request(app.getHttpServer()).get(
      '/recommendations/lobbies',
    );

    expect(response.status).toBe(401);
    expect(usersService.findOne).not.toHaveBeenCalled();
  });

  it('ranks lobbies end to end and never serializes the host email', async () => {
    usersService.findOne.mockResolvedValue(viewer);
    lobbiesService.findCurrentLobbyId.mockResolvedValue(null);
    lobbiesService.findRecommendationCandidates.mockResolvedValue([
      lobby('lobby-a', 'host-a'),
      lobby('lobby-b', 'host-b'),
    ]);

    const response = await get('/recommendations/lobbies?game=csgo&limit=5');

    expect(response.status).toBe(200);
    const body = bodyAs<LobbyRecommendationsBody>(response);
    expect(body).toMatchObject({ needsProfile: false, game: 'CS2' });
    expect(body.items).toHaveLength(2);
    expect(body.items[0].score).toBeGreaterThanOrEqual(body.items[1].score);
    expect(body.items[0].lobby.host).toEqual({
      id: 'host-a',
      username: 'host-host-a',
    });
    expect(body.items[0].lobby.neededRoles).toEqual(['Support']);
    expect(JSON.stringify(body)).not.toContain('@purdue.edu');
    expect(lobbiesService.findRecommendationCandidates).toHaveBeenCalledWith(
      viewer.id,
      'csgo',
    );
  });

  it('returns suggested users with campus domain while stripping email', async () => {
    usersService.findOne.mockResolvedValue(viewer);
    usersService.findRecommendationCandidates.mockResolvedValue([
      candidate('alex', 'alex@purdue.edu'),
      candidate('blair', 'blair@iu.edu'),
    ]);

    const response = await get('/recommendations/users?game=CS2&limit=5');

    expect(response.status).toBe(200);
    const body = bodyAs<SuggestedUsersBody>(response);
    expect(body).toMatchObject({ needsProfile: false, game: 'CS2' });
    expect(body.items.length).toBeGreaterThan(0);
    const user = body.items[0].user;
    expect(user).not.toHaveProperty('email');
    expect(['purdue.edu', 'iu.edu']).toContain(user.campusDomain);
    expect(user.preferredRoles).toEqual(['Support']);
    expect(JSON.stringify(body)).not.toContain('@purdue.edu');
    expect(JSON.stringify(body)).not.toContain('@iu.edu');
  });

  it('quick join skips a full lobby and joins the next recommendation', async () => {
    usersService.findOne.mockResolvedValue(viewer);
    lobbiesService.findCurrentLobbyId.mockResolvedValue(null);
    lobbiesService.findRecommendationCandidates.mockResolvedValue([
      lobby('lobby-a', 'host-a'),
      lobby('lobby-b', 'host-b'),
    ]);
    lobbiesService.joinLobby
      .mockRejectedValueOnce(new ConflictException('Lobby is full'))
      .mockResolvedValueOnce(undefined);

    const response = await quickJoin({ game: 'CS2' });

    expect(response.status).toBe(201);
    const body = bodyAs<QuickJoinBody>(response);
    expect(body).toMatchObject({
      lobbyId: 'lobby-b',
      joined: true,
      alreadyMember: false,
    });
    expect(lobbiesService.joinLobby).toHaveBeenNthCalledWith(
      1,
      'lobby-a',
      viewer.id,
    );
    expect(lobbiesService.joinLobby).toHaveBeenNthCalledWith(
      2,
      'lobby-b',
      viewer.id,
    );
  });

  it('falls back to create-lobby when no recommendation can be joined', async () => {
    usersService.findOne.mockResolvedValue(viewer);
    lobbiesService.findCurrentLobbyId.mockResolvedValue(null);
    lobbiesService.findRecommendationCandidates.mockResolvedValue([]);

    const response = await quickJoin({ game: 'CS2' });

    expect(response.status).toBe(201);
    const body = bodyAs<QuickJoinBody>(response);
    expect(body.fallback).toBe('create-lobby');
    expect(body.prefill).toEqual({ game: 'CS2', neededRoles: [] });
    expect(lobbiesService.joinLobby).not.toHaveBeenCalled();
  });

  it('rejects an out-of-range limit before the service is called', async () => {
    const response = await get('/recommendations/lobbies?limit=0');

    expect(response.status).toBe(400);
    expect(usersService.findOne).not.toHaveBeenCalled();
  });
});
