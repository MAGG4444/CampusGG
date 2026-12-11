import assert from 'node:assert/strict'
import test from 'node:test'
import { apiFetch, onUnauthorized } from '../src/api/request.js'
import { watchSessionActivity } from '../src/utils/sessionActivity.js'

const minute = 60_000

function clock({ legacy = false, renewalError } = {}) {
  const handlers = new Map()
  const events = {
    addEventListener: (name, handler) => handlers.set(name, handler),
    removeEventListener: name => handlers.delete(name),
  }
  let time = 0
  let expiration = 60 * minute
  let timer
  const browser = {
    ...events,
    document: { ...events, hidden: false },
    setTimeout(callback, delay) { timer = { callback, at: time + delay }; return 1 },
    clearTimeout() { timer = null },
  }
  const renewals = []
  const expirations = []
  watchSessionActivity({
    browser, now: () => time, lastActive: time, expiresAt: () => expiration,
    canRenew: !legacy, record() {}, expire: reason => expirations.push(reason),
    async renew() {
      renewals.push(time)
      if (renewalError) throw renewalError
      expiration = time + 60 * minute
    },
  })
  return {
    renewals, expirations,
    advance(minutes, sleeping = false) {
      const end = time + minutes * minute
      while (!sleeping && timer && timer.at <= end) {
        time = timer.at
        timer.callback()
      }
      time = end
    },
    emit: (name, isTrusted = true) => handlers.get(name)?.({ isTrusted }),
  }
}

test('active input keeps the session past the original JWT expiry, then idle time signs out', async () => {
  const c = clock()
  for (const event of ['keydown', 'wheel', 'pointerdown', 'input']) {
    c.advance(26)
    await c.emit(event)
  }
  assert.equal(c.renewals.length, 4)
  assert.deepEqual(c.expirations, [])
  c.advance(29.9)
  assert.deepEqual(c.expirations, [])
  c.advance(0.1)
  assert.deepEqual(c.expirations, ['idle'])
})

test('passive refreshes, focus and synthetic events do not count as activity', async () => {
  const c = clock()
  c.advance(29)
  await c.emit('visibilitychange')
  await c.emit('focus')
  await c.emit('pointermove', false)
  c.advance(1)
  assert.deepEqual(c.expirations, ['idle'])
  assert.deepEqual(c.renewals, [])
})

test('waking after idle expiry cannot revive the session, even with delayed timers', async () => {
  const c = clock()
  c.advance(31, true)
  await c.emit('keydown')
  assert.deepEqual(c.expirations, ['idle'])
  assert.deepEqual(c.renewals, [])
})

test('old sessions retain their original access-token expiry', async () => {
  const c = clock({ legacy: true })
  for (let i = 0; i < 2; i++) { c.advance(25); await c.emit('wheel') }
  c.advance(10)
  assert.deepEqual(c.expirations, ['expired'])
  assert.deepEqual(c.renewals, [])
})

test('rejected renewal ends the session and network failures back off without signing out', async () => {
  const denied = clock({ renewalError: { status: 401 } })
  denied.advance(26)
  await denied.emit('input')
  assert.deepEqual(denied.expirations, ['expired'])
  const offline = clock({ renewalError: new TypeError('Offline') })
  offline.advance(26)
  await offline.emit('input')
  await offline.emit('input')
  assert.equal(offline.renewals.length, 1)
  offline.advance(1)
  await offline.emit('input')
  assert.equal(offline.renewals.length, 2)
  assert.deepEqual(offline.expirations, [])
})

test('requests resolve rotating credentials at send time and identify the bearer a 401 rejected', async () => {
  let current = 'first'
  const session = { readAccessToken: () => current }
  const rejected = []
  const stop = onUnauthorized(token => rejected.push(token))
  try {
    await apiFetch('/users/me', { token: session, fetchImpl: async (_, init) => {
      assert.equal(init.headers.Authorization, 'Bearer first')
      current = 'second'
      return new Response(null, { status: 401 })
    } })
    await apiFetch('/users/me', { token: session, fetchImpl: async (_, init) => {
      assert.equal(init.headers.Authorization, 'Bearer second')
      return new Response(null, { status: 200 })
    } })
    assert.deepEqual(rejected, ['first'])
  } finally { stop() }
})
