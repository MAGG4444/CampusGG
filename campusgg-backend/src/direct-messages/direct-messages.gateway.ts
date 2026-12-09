import { Logger, OnModuleDestroy } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import {
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import type { DefaultEventsMap, Namespace, Socket } from 'socket.io';
import { Repository } from 'typeorm';
import { Connection } from '../connections/connection.entity';
import { connectionPairKey } from '../connections/connections.service';
import { User } from '../users/user.entity';
import { DirectMessageEvents } from './direct-message-events';
import { PresenceService } from '../presence/presence.service';

interface DirectMessageSocketData {
  userId?: string;
  typingTarget?: string;
  lastTyping?: number;
  typingSent?: boolean;
}

type DirectMessageSocket = Socket<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  DirectMessageSocketData
>;

const room = (id: string) => `direct-user:${id.toLowerCase()}`;

@WebSocketGateway({ namespace: '/direct-messages', cors: { origin: '*' } })
export class DirectMessagesGateway
  implements
    OnGatewayInit,
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnModuleDestroy
{
  @WebSocketServer()
  server!: Namespace;

  private readonly logger = new Logger(DirectMessagesGateway.name);
  private readonly timers = new Map<
    DirectMessageSocket,
    ReturnType<typeof setTimeout>
  >();
  private unsubscribe?: () => void;

  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly events: DirectMessageEvents,
    private readonly presence: PresenceService,
  ) {}

  afterInit(): void {
    this.unsubscribe = this.events.subscribe((users, event, notificationId) => {
      // Only the private recipient room receives a notification ID. Details
      // stay behind the authenticated inbox API.
      const target = this.server.to(users.map(room));
      if (notificationId) target.emit(event, notificationId);
      else target.emit(event);
    });
  }

  async handleConnection(client: DirectMessageSocket): Promise<void> {
    try {
      const token: unknown = client.handshake.auth.token;
      if (typeof token !== 'string' || !token) throw new Error('Missing token');
      const payload =
        await this.jwt.verifyAsync<Record<string, unknown>>(token);
      const { sub, exp } = payload;
      if (
        typeof sub !== 'string' ||
        !isUUID(sub) ||
        typeof exp !== 'number' ||
        !Number.isFinite(exp)
      )
        throw new Error('Invalid token');
      const user = await this.users.findOneBy({
        id: sub.toLowerCase(),
        eduVerified: true,
      });
      const remaining = exp * 1000 - Date.now();
      if (
        !user ||
        remaining <= 0 ||
        remaining > 2_147_483_647 ||
        !client.connected
      )
        throw new Error('Invalid session');
      await client.join(room(user.id));
      if (!client.connected) return;
      this.timers.set(
        client,
        setTimeout(() => client.disconnect(true), remaining),
      );
      client.data.userId = user.id;
      this.presence.attach(client.id, user.id);
      client.emit('direct-messages:ready');
    } catch {
      // Do not echo tokens or database details back to a client.
      if (client.connected) client.disconnect(true);
    }
  }

  @SubscribeMessage('direct-messages:typing')
  async typing(
    client: DirectMessageSocket,
    payload: { target?: unknown; typing?: unknown } | null,
  ) {
    const viewer = client.data.userId;
    if (
      !viewer ||
      !payload ||
      typeof payload.target !== 'string' ||
      !isUUID(payload.target) ||
      typeof payload.typing !== 'boolean'
    )
      return;
    const target = payload.target.toLowerCase();
    if (target === viewer) return;
    if (!payload.typing) {
      if (client.data.typingTarget === target) this.stopTyping(client);
      return;
    }
    if (Date.now() - (client.data.lastTyping ?? 0) < 500) return;
    client.data.lastTyping = Date.now();
    if (client.data.typingTarget && client.data.typingTarget !== target)
      this.stopTyping(client);
    client.data.typingTarget = target;
    const accepted = await this.users.manager
      .getRepository(Connection)
      .existsBy({
        pairKey: connectionPairKey(viewer, target),
        status: 'accepted',
      });
    if (accepted && client.connected && client.data.typingTarget === target) {
      this.server.to(room(target)).volatile.emit('direct-messages:typing', {
        sender: viewer,
        typing: true,
      });
      client.data.typingSent = true;
    }
  }

  private stopTyping(client: DirectMessageSocket) {
    if (
      client.data?.typingSent &&
      client.data.typingTarget &&
      client.data.userId
    ) {
      this.server
        .to(room(client.data.typingTarget))
        .volatile.emit('direct-messages:typing', {
          sender: client.data.userId,
          typing: false,
        });
    }
    if (client.data) {
      delete client.data.typingSent;
      delete client.data.typingTarget;
    }
  }

  handleDisconnect(client: DirectMessageSocket): void {
    this.stopTyping(client);
    this.presence.detach(client.id);
    const timer = this.timers.get(client);
    if (timer) clearTimeout(timer);
    this.timers.delete(client);
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this.logger.debug('Direct message notification gateway stopped');
  }
}
