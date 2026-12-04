import { invitationExpired, INVITATION_LIFETIME_MS } from './lobby-invitation';

describe('Lobby invitation expiry', () => {
  it('expires exactly one hour after creation', () => {
    const created = new Date('2026-12-02T12:00:00Z');
    expect(INVITATION_LIFETIME_MS).toBe(3600000);
    expect(invitationExpired(created, created.getTime() + 3599999)).toBe(false);
    expect(invitationExpired(created, created.getTime() + 3600000)).toBe(true);
    expect(invitationExpired(created, created.getTime() + 3600001)).toBe(true);
  });
});
