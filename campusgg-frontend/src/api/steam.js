import { request } from './request.js'

export async function getSteamLinkUrl(token, fetchImpl) {
  if (!token) throw new Error('Please sign in before linking Steam.')

  const data = await request('/steam/link', { token, fetchImpl })

  if (!data || typeof data.url !== 'string' || !data.url) {
    throw new Error('Invalid Steam link response from server.')
  }

  return data.url
}

export async function getSteamStats(
  token,
  { top = 10, refresh = false, signal, fetchImpl } = {},
) {
  if (!token) throw new Error('Please sign in to view Steam stats.')

  const params = new URLSearchParams({ top: String(top) })
  if (refresh) params.set('refresh', 'true')

  const data = await request(`/steam/stats?${params.toString()}`, {
    token,
    signal,
    fetchImpl,
  })

  if (!data || typeof data.status !== 'string') {
    throw new Error('Invalid Steam stats response from server.')
  }

  return data
}

export async function getFriendSteamStats(
  token,
  userId,
  { top = 5, signal, fetchImpl } = {},
) {
  if (!token) throw new Error('Please sign in to view Steam stats.')
  if (!userId) throw new Error('A friend is required to view Steam stats.')

  const params = new URLSearchParams({ top: String(top) })
  const data = await request(
    `/steam/friends/${encodeURIComponent(userId)}/stats?${params.toString()}`,
    { token, signal, fetchImpl },
  )

  if (!data || typeof data.status !== 'string') {
    throw new Error('Invalid Steam stats response from server.')
  }

  return data
}

function steamProfilePath(userId) {
  if (userId === undefined) return '/steam'
  if (!userId) throw new Error('A friend is required to view Steam stats.')
  return `/steam/friends/${encodeURIComponent(userId)}`
}

export async function getSteamActivity(token, { userId, signal, fetchImpl } = {}) {
  if (!token) throw new Error('Please sign in to view Steam activity.')

  const data = await request(`${steamProfilePath(userId)}/activity`, { token, signal, fetchImpl })
  if (data?.status === 'NOT_LINKED') return data
  if (!['VISIBLE', 'UNAVAILABLE'].includes(data?.presenceStatus)
      || !(data.currentGame === null || typeof data.currentGame?.name === 'string')
      || !(data.recentGames === null || Array.isArray(data.recentGames))) {
    throw new Error('Invalid Steam activity response from server.')
  }
  return data
}

export async function getSteamAchievements(token, appId, { userId, signal, fetchImpl } = {}) {
  if (!token) throw new Error('Please sign in to view Steam achievements.')
  if (!Number.isInteger(appId) || appId < 1 || appId > 0xffffffff) {
    throw new Error('A valid Steam game is required.')
  }

  const data = await request(`${steamProfilePath(userId)}/achievements/${appId}`, {
    token, signal, fetchImpl,
  })
  if (['NOT_LINKED', 'UNSUPPORTED', 'UNAVAILABLE'].includes(data?.status)) return data
  if (data?.status !== 'OK' || !Number.isInteger(data.unlocked)
      || !Number.isInteger(data.total) || data.unlocked < 0 || data.total < data.unlocked
      || !Array.isArray(data.recent)) {
    throw new Error('Invalid Steam achievements response from server.')
  }
  return data
}

export async function unlinkSteamAccount(token, fetchImpl) {
  if (!token) throw new Error('Please sign in before unlinking Steam.')

  const data = await request('/steam/link', {
    method: 'DELETE',
    token,
    fetchImpl,
  })

  if (!data || data.status !== 'NOT_LINKED') {
    throw new Error('Invalid Steam unlink response from server.')
  }

  return data
}
