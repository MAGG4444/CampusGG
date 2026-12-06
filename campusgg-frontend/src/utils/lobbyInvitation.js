export function invitationStatus(invitation, now, accepted = false) {
  if (accepted || invitation.acceptedAt) return 'accepted'
  const deadline = Date.parse(invitation.expiresAt)
  return !Number.isFinite(deadline) || now >= deadline ? 'expired' : 'pending'
}

export function remainingInvitationMinutes(invitation, now) {
  return Math.max(0, Math.ceil((Date.parse(invitation.expiresAt) - now) / 60000))
}
