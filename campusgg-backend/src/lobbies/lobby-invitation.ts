export const INVITATION_LIFETIME_MS = 60 * 60 * 1000;

export function invitationExpired(createdAt: Date, now = Date.now()): boolean {
  return now >= createdAt.getTime() + INVITATION_LIFETIME_MS;
}
