const recentFriendLimit = 3

export function groupInviteFriends(friends, conversations, participants, query = '') {
  const members = new Set(participants.map(person => person.id))
  const remaining = new Map()
  for (const friend of friends) {
    if (!members.has(friend.id)) remaining.set(friend.id, friend)
  }

  // Conversation summaries arrive in descending order of the last direct message.
  const recent = []
  for (const { id, lastMessage } of conversations) {
    if (!lastMessage || !remaining.has(id)) continue
    recent.push(remaining.get(id))
    remaining.delete(id)
    if (recent.length === recentFriendLimit) break
  }

  const search = query.trim().toLowerCase().replace(/^@/, '')
  const matches = friend => `${friend.name} ${friend.username}`.toLowerCase().includes(search)
  return { recent: recent.filter(matches), others: [...remaining.values()].filter(matches) }
}
