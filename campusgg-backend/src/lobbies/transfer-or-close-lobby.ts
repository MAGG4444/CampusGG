import { EntityManager } from 'typeorm';
import { Lobby } from './lobby.entity';
import { LobbyMember, LobbyMemberRole } from './lobby-member.entity';

// The caller holds the lobby row lock for the duration of the transfer.
export async function transferOrCloseLobby(
  manager: EntityManager,
  lobby: Lobby,
) {
  const next = await manager.findOne(LobbyMember, {
    where: { lobby: { id: lobby.id }, role: LobbyMemberRole.MEMBER },
    relations: { user: true },
    order: { joinedAt: 'ASC', id: 'ASC' },
  });
  if (!next) {
    await manager.remove(Lobby, lobby);
    return 'closed';
  }
  next.role = LobbyMemberRole.HOST;
  lobby.host = next.user;
  await manager.save(LobbyMember, next);
  await manager.save(Lobby, lobby);
  return 'transferred';
}
