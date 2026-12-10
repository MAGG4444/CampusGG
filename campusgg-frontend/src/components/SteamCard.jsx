import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ExternalLink,
  Link2,
  RefreshCw,
  Unlink,
} from 'lucide-react'
import ConfirmationModal from './ConfirmationModal.jsx'
import SteamActivity from './SteamActivity.jsx'
import SteamLogo from './SteamLogo.jsx'
import { SteamLibraryCount, SteamProfileLink } from './SteamAccountInfo.jsx'
import {
  getSteamLinkUrl,
  getSteamStats,
  unlinkSteamAccount,
} from '../api/steam.js'
import {
  STEAM_PRIVACY_URL,
  steamSyncedLabel,
} from '../utils/steam.js'

const TOP_GAMES = 5

export default function SteamCard({ token, onNavigate }) {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionBusy, setActionBusy] = useState('')
  const [confirmingUnlink, setConfirmingUnlink] = useState(false)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const controllerRef = useRef(null)

  const requestStats = useCallback(
    (signal, refresh = false) =>
      getSteamStats(token, { top: TOP_GAMES, refresh, signal }),
    [token],
  )

  const loadStats = useCallback(async ({ refresh = false } = {}) => {
    if (!token) return

    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller

    setLoading(true)
    setLoadError('')

    try {
      const next = await requestStats(controller.signal, refresh)

      if (!controller.signal.aborted) setStats(next)
    } catch (error) {
      if (controller.signal.aborted || error?.name === 'AbortError') return
      setLoadError(
        error instanceof Error ? error.message : 'Unable to load Steam stats.',
      )
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [token, requestStats])

  useEffect(() => {
    const controller = new AbortController()
    controllerRef.current = controller

    requestStats(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setStats(next)
      })
      .catch((error) => {
        if (controller.signal.aborted || error?.name === 'AbortError') return
        setLoadError(
          error instanceof Error ? error.message : 'Unable to load Steam stats.',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [requestStats])

  function goToSteam(url) {
    if (onNavigate) {
      onNavigate(url)
      return
    }

    window.location.assign(url)
  }

  async function handleLink() {
    setActionError('')
    setActionBusy('link')

    try {
      const url = await getSteamLinkUrl(token)
      goToSteam(url)
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Unable to start Steam linking.',
      )
    } finally {
      setActionBusy('')
    }
  }

  async function handleSync() {
    setActionError('')
    setActionBusy('sync')
    setRefreshVersion(version => version + 1)

    try {
      await loadStats({ refresh: true })
    } finally {
      setActionBusy('')
    }
  }

  async function handleUnlink() {
    setActionError('')
    setActionBusy('unlink')

    try {
      await unlinkSteamAccount(token)
      setStats({ status: 'NOT_LINKED' })
      setLoadError('')
      setConfirmingUnlink(false)
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Unable to unlink Steam.',
      )
    } finally {
      setActionBusy('')
    }
  }

  if (!token) return null

  const busy = actionBusy !== ''

  const linked = stats && stats.status !== 'NOT_LINKED'
  const syncLabel = loading ? 'Syncing Steam' : 'Sync Steam now'

  function renderBody() {
    if (loading && !stats && !loadError) {
      return <p className="steam-copy steam-loading">Loading Steam profile…</p>
    }

    if (loadError && !stats) {
      return (
        <>
          <div className="steam-notice steam-notice-warning">
            <AlertTriangle size={18} aria-hidden="true" />
            <p>{loadError}</p>
          </div>
          <div className="steam-actions">
            <button className="steam-action steam-action-primary" type="button"
              onClick={() => loadStats()} disabled={loading}>
              <RefreshCw size={16} aria-hidden="true" /> Try again
            </button>
          </div>
        </>
      )
    }

    if (!stats) return null

    if (stats.status === 'NOT_LINKED') {
      return (
        <>
          <p className="steam-copy">
            Show your Steam games and achievements on your profile.
          </p>
          <button className="steam-action steam-action-primary" type="button"
            onClick={handleLink} disabled={busy}>
            <Link2 size={16} aria-hidden="true" />
            {actionBusy === 'link' ? 'Opening Steam…' : 'Link Steam'}
          </button>
        </>
      )
    }

    if (stats.status === 'OK') return null

    if (stats.status === 'PRIVATE_OR_EMPTY') {
      return (
        <>
          <div className="steam-notice steam-notice-warning">
            <AlertTriangle size={18} aria-hidden="true" />
            <p>
              Steam shared no games. If your library has games, set <strong>Game details</strong> to{' '}
              <strong>Public</strong> and sync again.
            </p>
          </div>
          <a className="steam-privacy-link" href={STEAM_PRIVACY_URL}
            target="_blank" rel="noreferrer">
            Open Steam privacy settings
            <ExternalLink size={14} aria-hidden="true" />
          </a>
          <p className="steam-meta">{steamSyncedLabel(stats.fetchedAt)}</p>
        </>
      )
    }

    return (
      <>
        <div className="steam-notice steam-notice-warning">
          <AlertTriangle size={18} aria-hidden="true" />
          <p>{stats.message || 'Steam is temporarily unavailable. Please try again shortly.'}</p>
        </div>
        <button className="steam-action steam-action-primary" type="button"
          onClick={handleSync} disabled={busy || loading}>
          <RefreshCw size={16} aria-hidden="true" /> {loading ? 'Retrying…' : 'Try again'}
        </button>
      </>
    )
  }

  return (
    <section className="profile-section profile-steam" aria-labelledby="steam-heading">
      <div className="steam-profile-heading">
        <SteamLogo size={26} />
        <h2 id="steam-heading">Steam</h2>
        {stats?.status === 'OK' && <SteamLibraryCount stats={stats} />}
        {linked && (
          <div className="steam-profile-tools">
            <SteamProfileLink href={stats.profileUrl} />
            {stats.status !== 'UNAVAILABLE' && (
              <button className="steam-icon-action" type="button" aria-label={syncLabel}
                title={stats.fetchedAt ? `${syncLabel} · ${steamSyncedLabel(stats.fetchedAt)}` : syncLabel}
                onClick={handleSync} disabled={busy || loading}>
                <RefreshCw size={17} aria-hidden="true" className={loading ? 'steam-spin' : undefined} />
              </button>
            )}
            <button className="steam-icon-action danger" type="button" aria-label="Unlink Steam" title="Unlink Steam"
              onClick={() => { setActionError(''); setConfirmingUnlink(true) }} disabled={busy || loading}>
              <Unlink size={17} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div aria-live="polite" aria-atomic="true">
        {actionError && !confirmingUnlink && (
          <p className="profile-error steam-action-error" role="alert">{actionError}</p>
        )}
        {loadError && stats && (
          <p className="profile-error steam-action-error" role="alert">{loadError}</p>
        )}
      </div>

      {linked && (
        <SteamActivity key={stats.steamId} token={token} stats={stats} refreshVersion={refreshVersion} />
      )}
      {renderBody()}

      {confirmingUnlink && (
        <ConfirmationModal
          title="Unlink Steam account?"
          message="Your Steam activity, achievements and playtime will be removed from your profile. You can link an account again at any time."
          confirmLabel="Unlink Steam"
          destructive
          busy={actionBusy === 'unlink'}
          error={actionError}
          onCancel={() => { setActionError(''); setConfirmingUnlink(false) }}
          onConfirm={handleUnlink}
        />
      )}
    </section>
  )
}
