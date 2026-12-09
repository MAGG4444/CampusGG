import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { UsersService } from '../users/users.service';
import { Lobby, LobbyVisibility } from './lobby.entity';
import { LobbyMember } from './lobby-member.entity';
import { LobbiesService } from './lobbies.service';

describe('host lobby editing', () => {
  const dto = { lobbyName: 'New name', details: 'New details', participantLimit: 4 };
  function setup(host = true, count = 2, exists = true) {
    const lobby = { id: 'lobby', visibility: LobbyVisibility.PUBLIC, subtitle: 'Legacy summary' };
    const save = jest.fn().mockImplementation((_entity: unknown, values: unknown) => Promise.resolve(values));
    const manager = { findOne: jest.fn((entity: unknown) => Promise.resolve(entity === Lobby ? (exists ? lobby : null) : entity === LobbyMember && host ? {} : null)), count: jest.fn().mockResolvedValue(count), save };
    const repository = { manager: { transaction: (work: (m: typeof manager) => unknown) => work(manager) } } as unknown as Repository<Lobby>;
    return { service: new LobbiesService(repository, {} as UsersService), save };
  }
  it('updates editable data for the current host', async () => {
    const { service, save } = setup();
    await expect(service.editLobby('lobby', 'host', dto)).resolves.toMatchObject(dto);
    expect(save).toHaveBeenCalledTimes(1);
  });
  it('rejects nonhosts, missing lobbies and invalid capacity', async () => {
    await expect(setup(false).service.editLobby('lobby', 'member', dto)).rejects.toThrow(ForbiddenException);
    await expect(setup(true, 5).service.editLobby('lobby', 'host', dto)).rejects.toThrow(ConflictException);
    await expect(setup(true, 2, false).service.editLobby('lobby', 'host', dto)).rejects.toThrow(NotFoundException);
  });
  it('saves an empty description and preserves an omitted legacy subtitle', async () => {
    await expect(setup().service.editLobby('lobby', 'host', { lobbyName: 'Updated' }))
      .resolves.toMatchObject({ details: '', subtitle: 'Legacy summary' });
  });
});
