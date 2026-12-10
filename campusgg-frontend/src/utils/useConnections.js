import { onPageReturn } from './onPageReturn.js'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { changeConnection, getConnections, searchPlayers } from '../api/connections.js'

const empty = { friends: [], incoming: [], outgoing: [] }

export function useConnectionLists(token, friendshipRevision) {
  const [lists, setLists] = useState({ status: 'idle', ...empty })
  const [revision, setRevision] = useState(0)
  const sendingRequests = useRef(new Set())
  const profileCache = useMemo(() => token ? new Map() : null, [token])
  const listGeneration = useRef(0)
  const refresh = useCallback(() => setRevision(value => value + 1), [])

  useLayoutEffect(() => { profileCache?.clear() }, [profileCache, friendshipRevision])

  useEffect(() => {
    if (!token) return undefined
    const controller = new AbortController()
    const generation = listGeneration.current
    const current = () => !controller.signal.aborted && generation === listGeneration.current
    getConnections(token, { signal: controller.signal })
      .then(data => {
        if (!current()) return
        const friendIds = new Set(data.friends.map(person => person.id))
        for (const id of profileCache.keys()) if (!friendIds.has(id)) profileCache.delete(id)
        setLists({ status: 'ready', ...data })
      })
      .catch(error => {
        if (!current()) return
        if (error.status === 401 || error.status === 403) {
          profileCache.clear()
          setLists({ status: 'error', ...empty })
        } else {
          setLists(previous => ({ ...previous, status: 'error' }))
        }
      })
    return () => controller.abort()
  }, [token, revision, friendshipRevision, profileCache])

  useEffect(() => {
    if (!token) return undefined
    return onPageReturn(refresh)
  }, [token, refresh])

  async function requestFriend(person) {
    if (!token || lists.status !== 'ready' || sendingRequests.current.has(person.id)) return false
    sendingRequests.current.add(person.id)
    try {
      const { relationship } = await changeConnection(token, person.id, 'request')
      if (relationship !== 'outgoing') throw new Error('Friend request was not confirmed.')
      reconcileLists(previous => previous.outgoing.some(item => item.id === person.id) ? previous : {
        ...previous, outgoing: [...previous.outgoing, { ...person, relationship }],
      })
      return true
    } finally {
      sendingRequests.current.delete(person.id)
    }
  }

  function reconcileLists(update) {
    // Ignore reads started before this mutation was confirmed.
    listGeneration.current++
    setLists(update)
    refresh()
  }

  async function acceptRequest(person) {
    const { relationship } = await changeConnection(token, person.id, 'accept')
    if (relationship !== 'friend') throw new Error('Acceptance was not confirmed.')
    reconcileLists(previous => ({
      ...previous,
      incoming: previous.incoming.filter(item => item.id !== person.id),
      friends: previous.friends.some(item => item.id === person.id)
        ? previous.friends : [...previous.friends, { ...person, relationship }],
    }))
  }

  async function removeRequest(person, action, list) {
    const { relationship } = await changeConnection(token, person.id, action)
    if (relationship !== 'none') throw new Error('Request removal was not confirmed.')
    reconcileLists(previous => ({
      ...previous,
      [list]: previous[list].filter(item => item.id !== person.id),
    }))
  }

  return { ...lists, profileCache, requestFriend, acceptRequest, refresh,
    cancelRequest: person => removeRequest(person, 'cancel', 'outgoing'),
    declineRequest: person => removeRequest(person, 'decline', 'incoming'),
  }
}

export function useConnectionSearch(token, query) {
  const [search, setSearch] = useState({ status: 'idle', items: [], query: '' })
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  const trimmed = query.trim()
  const enabled = Boolean(token) && trimmed.length >= 2 && trimmed.length <= 100

  useEffect(() => {
    if (!enabled) return undefined
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchPlayers(token, trimmed, { signal: controller.signal })
        .then(items => { if (!controller.signal.aborted) setSearch({ status: 'ready', items, query: trimmed }) })
        .catch(() => { if (!controller.signal.aborted) setSearch({ status: 'error', items: [], query: trimmed }) })
    }, 250)
    const stop = onPageReturn(refresh)
    return () => { clearTimeout(timer); controller.abort(); stop?.() }
  }, [enabled, token, trimmed, revision, refresh])

  const activeSearch = !enabled ? { status: 'idle', items: [] } : search.query === trimmed ? search : { status: 'loading', items: [] }
  return { ...activeSearch, refresh }
}
