import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import {
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import type { DefaultEventsMap, Namespace, Socket } from 'socket.io';
import { Repository } from 'typeorm';
import { LobbyMember } from './lobby-member.entity';

interface LobbyTypingSession {
  lobbyId: string;
  userId: string;
  expiresAt: number;
  lastStart: number;
  typing: boolean;
  revision: number;
}

type LobbySocket = Socket<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  { session?: LobbyTypingSession }
>;

const room = (lobbyId: string, userId: string) =>
  `lobby-typing:${lobbyId}:${userId}`;

@WebSocketGateway({ namespace: '/lobby-typing', cors: { origin: '*' } })
export class LobbyTypingGateway {
  @WebSocketServer()
  private server!: Namespace;

  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(LobbyMember)
    private readonly members: Repository<LobbyMember>,
  ) {}

  async handleConnection(client: LobbySocket) {
    try {
      const { token, lobbyId }: { token?: unknown; lobbyId?: unknown } =
        client.handshake.auth;
      if (
        typeof token !== 'string' ||
        typeof lobbyId !== 'string' ||
        !isUUID(lobbyId)
      ) {
        throw new Error('Invalid session');
      }
      const { sub, exp } =
        await this.jwt.verifyAsync<Record<string, unknown>>(token);
      if (typeof sub !== 'string' || !isUUID(sub) || typeof exp !== 'number') {
        throw new Error('Invalid session');
      }
      const normalizedLobby = lobbyId.toLowerCase();
      const userId = sub.toLowerCase();
      const member = await this.members.existsBy({
        lobby: { id: normalizedLobby },
        user: { id: userId, eduVerified: true },
      });
      const expiresAt = exp * 1000;
      const remaining = expiresAt - Date.now();
      if (
        !member ||
        !Number.isFinite(remaining) ||
        remaining <= 0 ||
        remaining > 2_147_483_647
      ) {
        throw new Error('Invalid session');
      }
      if (!client.connected) return;
      await client.join(room(normalizedLobby, userId));
      if (!client.connected) return;
      const expiry = setTimeout(() => client.disconnect(), remaining);
      client.once('disconnect', () => clearTimeout(expiry));
      client.data.session = {
        lobbyId: normalizedLobby,
        userId,
        expiresAt,
        lastStart: 0,
        typing: false,
        revision: 0,
      };
      client.emit('lobby-typing:ready');
    } catch {
      client.disconnect();
    }
  }

  @SubscribeMessage('lobby-typing:update')
  async update(client: LobbySocket, typing: unknown) {
    const session = client.data.session;
    if (
      !session ||
      session.expiresAt <= Date.now() ||
      typeof typing !== 'boolean'
    )
      return;
    const now = Date.now();
    if (typing ? now - session.lastStart < 650 : !session.typing) return;
    if (typing) session.lastStart = now;
    session.typing = typing;
    const revision = ++session.revision;
    const members = await this.members.find({
      where: { lobby: { id: session.lobbyId }, user: { eduVerified: true } },
      relations: { user: true },
    });
    if (!client.connected || revision !== session.revision) return;
    const author = members.find(({ user }) => user.id === session.userId);
    if (!author) {
      client.disconnect();
      return;
    }
    // Refresh membership so clients that already left cannot receive typing events.
    const audience = members
      .filter(({ user }) => user.id !== session.userId)
      .map(({ user }) => room(session.lobbyId, user.id));
    if (audience.length > 0) {
      this.server.to(audience).volatile.emit('lobby-typing:update', {
        userId: author.user.id,
        name: author.user.displayName?.trim() || author.user.username,
        typing,
      });
    }
  }
}
