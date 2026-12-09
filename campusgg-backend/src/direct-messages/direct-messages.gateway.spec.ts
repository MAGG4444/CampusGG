jest.mock('@nestjs/jwt', () => ({ JwtService: jest.fn() }));
import type { JwtService } from '@nestjs/jwt';
import type { Namespace } from 'socket.io';
import type { Repository } from 'typeorm';
import type { PresenceService } from '../presence/presence.service';
import type { User } from '../users/user.entity';
import { DirectMessageEvents } from './direct-message-events';
import { DirectMessagesGateway } from './direct-messages.gateway';

describe('direct-message typing', () => {
  const sender = '9c7001b0-a83a-471a-a092-2a3e1e354e92';
  const target = '796501d4-1029-4f69-85a7-e7cc66d9ba7c';
  function setup(accepted: boolean) {
    const existsBy = jest.fn().mockResolvedValue(accepted);
    const users = { manager: { getRepository: () => ({ existsBy }) } };
    const presence = { detach: jest.fn() };
    const gateway = new DirectMessagesGateway(
      {} as JwtService,
      users as unknown as Repository<User>,
      new DirectMessageEvents(),
      presence as unknown as PresenceService,
    );
    const emit = jest.fn();
    const to = jest.fn(() => ({ volatile: { emit } }));
    gateway.server = { to } as unknown as Namespace;
    const client = { connected: true, data: { userId: sender } } as Parameters<
      DirectMessagesGateway['typing']
    >[0];
    return { gateway, client, emit, to, existsBy };
  }

  it('only relays accepted friends, throttles repeated starts and clears on disconnect', async () => {
    const { gateway, client, emit, to, existsBy } = setup(true);
    await gateway.typing(client, { target, typing: true });
    await gateway.typing(client, { target, typing: true });
    expect(existsBy).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledWith('direct-user:' + target);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith('direct-messages:typing', {
      sender,
      typing: true,
    });
    gateway.handleDisconnect(client);
    expect(emit).toHaveBeenLastCalledWith('direct-messages:typing', {
      sender,
      typing: false,
    });
  });

  it('discards unauthorized events and a start canceled during authorization', async () => {
    const { gateway, client, to, existsBy } = setup(false);
    await gateway.typing(client, { target, typing: true });
    expect(to).not.toHaveBeenCalled();
    const next = { connected: true, data: { userId: sender } } as Parameters<
      DirectMessagesGateway['typing']
    >[0];
    let finish!: (accepted: boolean) => void;
    existsBy.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const started = gateway.typing(next, { target, typing: true });
    await gateway.typing(next, { target, typing: false });
    finish(true);
    await started;
    expect(to).not.toHaveBeenCalled();
  });
});
