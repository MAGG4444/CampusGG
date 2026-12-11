
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AuthContext } from './authContext.js'
import { deleteCurrentUser, getCurrentUser, updateUserProfile } from '../api/users.js'
import { deleteAccountDrafts } from '../utils/draftStorage.js'
import { sessionWithProfile } from '../utils/profile.js'

import { onUnauthorized, request } from '../api/request.js'
import { idleTimeout, tokenClaims, watchSessionActivity } from '../utils/sessionActivity.js'
import { useNotifications } from '../components/notifications/useNotifications.js'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const SESSION_KEY = 'campusgg-auth'
const ACTIVITY_KEY = 'campusgg-last-activity'

function clearSession() {
  sessionStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(ACTIVITY_KEY)
}

// Restore a saved session if the JWT has not expired.
function restoreSession() {
  try {
    const stored = sessionStorage.getItem(SESSION_KEY)

    if (!stored) {
      return null
    }

    const session = JSON.parse(stored)
    const payload = tokenClaims(session.token)
    const lastActive = Number(sessionStorage.getItem(ACTIVITY_KEY))

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.exp !== 'number' ||
      payload.exp * 1000 <= Date.now() ||
      (lastActive > 0 && Date.now() - lastActive >= idleTimeout) ||
      session.user?.id !== payload.sub
    ) {
      clearSession()
      return null
    }

    return { ...session, sessionId: session.sessionId ?? `${payload.sub}:${payload.iat}`, expiresAt: payload.exp * 1000 }
  } catch {
    clearSession()
    return null
  }
}

export function AuthProvider({ children, onExpired }) {
  const [session, setSession] = useState(restoreSession)
  const sessionRef = useRef(session)
  const [initialActivity] = useState(() => Number(sessionStorage.getItem(ACTIVITY_KEY)) || Date.now())
  const lastActivity = useRef(initialActivity)
  const profileRequest = useRef(false)
  const deletionChannel = useRef(null)

  const { addNotification } = useNotifications()
  const endDeletedAccountSession = useCallback((userId) => {
    const current = sessionRef.current
    if (!current || current.user.id !== userId) return false
    if (sessionStorage.getItem('campusgg-pending-email') === current.user.email) {
      sessionStorage.removeItem('campusgg-pending-email')
    }
    clearSession()
    sessionRef.current = null
    setSession(null)
    addNotification({ type: 'success', title: 'Your account has been deleted.' })
    return true
  }, [addNotification])

  useEffect(() => {
    if (!window.BroadcastChannel) return
    const channel = new window.BroadcastChannel('campusgg-account-deletion')
    deletionChannel.current = channel
    channel.onmessage = event => endDeletedAccountSession(event.data)
    return () => { deletionChannel.current = null; channel.close() }
  }, [endDeletedAccountSession])

  const expireSession = useEffectEvent((reason) => {
    if (!sessionRef.current) return
    sessionRef.current = null
    clearSession()
    setSession(null)
    addNotification({ type: 'warning', title: reason === 'idle'
      ? 'Signed out after 30 minutes of inactivity. Please sign in again.'
      : 'Your session has expired. Please sign in again.' })
    onExpired()
  })
  useLayoutEffect(() => onUnauthorized(rejectedToken => {
    if (sessionRef.current?.token === rejectedToken) expireSession('expired')
  }), [])

  const sessionId = session?.sessionId
  useEffect(() => {
    const original = sessionRef.current
    if (!sessionId || original?.sessionId !== sessionId) return
    let lastSaved = lastActivity.current
    function flush() {
      if (sessionRef.current?.sessionId !== sessionId) return
      lastSaved = lastActivity.current
      sessionStorage.setItem(ACTIVITY_KEY, String(lastSaved))
    }
    flush()
    const stop = watchSessionActivity({
      lastActive: lastActivity.current,
      expiresAt: () => sessionRef.current?.expiresAt ?? 0,
      canRenew: Boolean(original.renewalToken),
      record(time) {
        lastActivity.current = time
        if (time - lastSaved >= 5000) flush()
      },
      expire(reason) {
        if (sessionRef.current?.sessionId === sessionId) expireSession(reason)
      },
      async renew() {
        const before = sessionRef.current
        if (before?.sessionId !== sessionId) return
        const data = await request('/api/auth/renew', { method: 'POST', body: JSON.stringify({ renewal_token: before.renewalToken }) })
        const current = sessionRef.current
        if (current?.sessionId !== sessionId || current.token !== before.token) return
        const claims = tokenClaims(data.access_token)
        if (!data.renewal_token || claims.sub !== current.user.id || !Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now()) {
          throw new Error('Invalid session renewal')
        }
        const updated = { ...current, token: data.access_token, renewalToken: data.renewal_token, expiresAt: claims.exp * 1000 }
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated))
        sessionRef.current = updated
        setSession(updated)
      },
    })
    window.addEventListener('pagehide', flush)
    return () => { stop(); window.removeEventListener('pagehide', flush) }
  }, [sessionId])

  // Refresh cached profile fields without invalidating an otherwise valid session.
  useEffect(() => {
    const original = sessionRef.current
    if (!original) return
    let cancelled = false
    getCurrentUser(original.token).then((account) => {
      if (cancelled || profileRequest.current || sessionRef.current?.user !== original.user) return
      if (account.id !== original.user.id) return
      const updated = { ...sessionRef.current, user: { ...sessionRef.current.user, ...account } }
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated))
      sessionRef.current = updated
      setSession(updated)
    }).catch(() => {
      // A transient refresh failure must not discard a valid cached session.
    })
    return () => { cancelled = true }
  }, [])

  const user = session?.user ?? null
  const accessToken = session?.token ?? null
  // Components use this stable key for their drafts, caches and route identity.
  // Resolve the current bearer only when sending an authenticated request.
  const token = useMemo(() => sessionId ? {
    toString: () => sessionId,
    readAccessToken() {
      const current = sessionRef.current
      if (current?.sessionId !== sessionId || Date.now() >= lastActivity.current + idleTimeout) {
        throw new Error('Your session has expired. Please sign in again.')
      }
      return current.token
    },
  } : null, [sessionId])

  const value = useMemo(
    () => ({
      user,
      token,
      accessToken,
      isAuthenticated: user !== null,

      async deleteAccount(password) {
        const original = sessionRef.current
        if (!original || original.sessionId !== sessionId) throw new Error('Please sign in to delete your account.')
        await deleteCurrentUser(password, token)
        try {
          deleteAccountDrafts(original.user.id)
        } catch {
          addNotification({ type: 'warning', title: 'Your account was deleted, but this browser could not clear your saved drafts.' })
        }
        deletionChannel.current?.postMessage(original.user.id)
        return endDeletedAccountSession(original.user.id)
      },

      clearAdminAccess() {
        const current = sessionRef.current
        if (!current?.user.isAdmin || current.sessionId !== sessionId) return
        const updated = { ...current, user: { ...current.user, isAdmin: false } }
        sessionRef.current = updated
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated))
        setSession(updated)
      },

      async updateProfile(values) {
        const original = sessionRef.current
        if (!original) throw new Error('Please sign in before updating your profile.')
        if (profileRequest.current) {
          throw new Error('A profile update is already in progress.')
        }
        profileRequest.current = true
        try {
          const response = await updateUserProfile(values, original.token)
          if (sessionRef.current?.sessionId !== original.sessionId) {
            throw new Error('Your session changed while the profile was saving.')
          }
          const updated = sessionWithProfile(sessionRef.current, response)
          sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated))
          sessionRef.current = updated
          setSession(updated)
          return updated.user
        } finally {
          profileRequest.current = false
        }
      },

      // Authenticate using the NestJS backend.
      async signIn(email, password) {
        const response = await fetch(`${API_URL}/api/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        })

        const data = await response.json()

        if (!response.ok) {
          const message = Array.isArray(data.message)
            ? data.message.join(', ')
            : data.message

          throw new Error(message || 'Unable to sign in')
        }

        if (!data.access_token) {
          throw new Error('No authentication token received')
        }

        // Extract the authenticated user's UUID.
        const payload = tokenClaims(data.access_token)

        if (
          typeof payload.sub !== 'string' ||
          typeof payload.exp !== 'number' ||
          payload.exp * 1000 <= Date.now()
        ) {
          throw new Error('Invalid authentication token')
        }

        // Retrieve private profile fields through the authenticated owner route.
        const authenticatedUser = await getCurrentUser(data.access_token)

        const newSession = {
          user: authenticatedUser,
          token: data.access_token,
          renewalToken: data.renewal_token,
          expiresAt: payload.exp * 1000,
          sessionId: crypto.randomUUID?.() ?? `${payload.sub}:${Date.now()}`,
        }

        lastActivity.current = Date.now()
        sessionStorage.setItem(ACTIVITY_KEY, String(lastActivity.current))
        sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify(newSession),
        )

        sessionRef.current = newSession
        setSession(newSession)

        return authenticatedUser
      },

      // Register a new student account with a .edu email.
      // The backend sends a 6-digit verification email and returns the user.
      async signUp({ email, username, displayName = '', password }) {
        const response = await fetch(`${API_URL}/api/auth/register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            username: username.trim(),
            displayName: displayName.trim(),
            password,
          }),
        })

        const data = await response.json()

        if (!response.ok) {
          const message = Array.isArray(data.message)
            ? data.message.join(', ')
            : data.message

          throw new Error(message || 'Unable to create account')
        }

        return data
      },

      // Verify a student email using the 6-digit code sent by the backend.
      async verifyEmail(email, code) {
        const response = await fetch(`${API_URL}/api/auth/verify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            code: code.trim(),
          }),
        })

        const data = await response.json()

        if (!response.ok) {
          const message = Array.isArray(data.message)
            ? data.message.join(', ')
            : data.message

          throw new Error(message || 'Unable to verify email')
        }

        return data
      },

      // Resend a fresh 6-digit verification code to an unverified account.
      async resendVerification(email) {
        const response = await fetch(`${API_URL}/api/auth/resend-verification`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
          }),
        })

        const data = await response.json()

        if (!response.ok) {
          const message = Array.isArray(data.message)
            ? data.message.join(', ')
            : data.message

          throw new Error(message || 'Unable to resend verification code')
        }

        return data
      },

      // End the local authentication session.
      signOut() {
        clearSession()
        sessionRef.current = null
        setSession(null)
      },
    }),
    [user, token, accessToken, sessionId, addNotification, endDeletedAccountSession],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
