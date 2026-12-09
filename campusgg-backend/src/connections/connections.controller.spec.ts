jest.mock('@nestjs/jwt', () => ({
  JwtService: jest.fn(),
}));

import { Test } from '@nestjs/testing';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SteamService } from '../steam/steam.service';
import { ConnectionsController } from './connections.controller';
import { ConnectionsService } from './connections.service';

describe('ConnectionsController', () => {
  it('requires JWT authentication for the whole controller', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, ConnectionsController),
    ).toContain(JwtAuthGuard);
  });

  it('uses the authenticated viewer for every endpoint', async () => {
    const getStats = jest.fn();
    const methods = {
      list: jest.fn(),
      search: jest.fn(),
      status: jest.fn(),
      request: jest.fn(),
      accept: jest.fn(),
      decline: jest.fn(),
      cancel: jest.fn(),
      remove: jest.fn(),
    };

    const module = await Test.createTestingModule({
      controllers: [ConnectionsController],
      providers: [
        { provide: SteamService, useValue: { getStats } },
        {
          provide: ConnectionsService,
          useValue: methods,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    const controller = module.get(ConnectionsController);

    const req = {
      user: { id: 'viewer' },
    } as AuthenticatedRequest;

    await controller.friends(req);
    await controller.incoming(req);
    await controller.outgoing(req);
    await controller.search(req, { q: 'player' });

    expect(methods.list.mock.calls).toEqual([
      ['viewer', 'friend'],
      ['viewer', 'incoming'],
      ['viewer', 'outgoing'],
    ]);

    expect(methods.search).toHaveBeenCalledWith('viewer', 'player');

    for (const action of [
      'status',
      'request',
      'accept',
      'decline',
      'cancel',
      'remove',
    ] as const) {
      await controller[action](req, 'target');

      expect(methods[action]).toHaveBeenCalledWith('viewer', 'target');
    }

    methods.status.mockResolvedValue({ relationship: 'incoming', userId: 'target' });
    await expect(controller.steamPlaytime(req, 'target')).rejects.toThrow('accepted friendship');
    expect(getStats).not.toHaveBeenCalled();

    methods.status.mockResolvedValue({ relationship: 'friend', userId: 'target' });
    getStats.mockResolvedValue({ status: 'OK', steamId: 'private-id',
      topGames: [{ appId: 730, name: 'CS2', playtimeForeverMinutes: 120 }] });
    await expect(controller.steamPlaytime(req, 'target')).resolves.toEqual({
      status: 'OK', games: [{ appId: 730, name: 'CS2', minutes: 120 }],
    });
    expect(getStats).toHaveBeenCalledWith('target', { top: 10, refresh: false });
    await module.close();
  });
});
