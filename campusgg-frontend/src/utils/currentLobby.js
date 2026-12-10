export function currentLobbyFromFeed(joinedLobbyIds, getLobbyRole, lobbies) {
  const id = joinedLobbyIds[0]
  if (!id) return null
  const lobby = lobbies.find(item => String(item.id) === id)
  return lobby ? { ...lobby, role: getLobbyRole(id) } : null
}

export async function attemptLobbyJoin({ lobby, joinLobby, signal, confirmation }) {
  signal?.throwIfAborted()
  try {
    await joinLobby(lobby.id, signal, confirmation)
  } catch (error) {
    signal?.throwIfAborted()
    if (error.status !== 409) throw error
    if (error.data?.confirmation) return error.data.confirmation
    if (error.data?.code !== 'ALREADY_IN_TARGET_LOBBY') throw error
  }
  return null
}
