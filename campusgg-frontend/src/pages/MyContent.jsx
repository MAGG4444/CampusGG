import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { getMyForumPosts } from '../api/forum.js'
import { getMyLobbies } from '../api/lobbies.js'
import { myContentLocation } from '../utils/myContentNavigation.js'
import DraftList from '../components/DraftList.jsx'
import ContentCreateAction from '../components/ContentCreateAction.jsx'
import './MyContent.css'

const PAGE_SIZE = 10
const TABS = [['posts', 'My Posts'], ['lobbies', 'My Lobbies'], ['drafts', 'My Drafts']]

function ContentList({ tab, page, token, changePage, returnTo, pages }) {
  const [data, setData] = useState(() => pages.get(returnTo))
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (data) return
    const controller = new AbortController()
    const fetchPage = tab === 'posts' ? getMyForumPosts : getMyLobbies
    fetchPage(token, { page, limit: PAGE_SIZE, signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return
      pages.set(returnTo, data)
      setData(data)
    }).catch(error => {
      // Unmounted/account-switched requests cannot update state.
      if (controller.signal.aborted) return
      setError(error.message || 'Unable to load your content.')
    })
    return () => controller.abort()
  }, [tab, page, token, pages, returnTo, retry, data])

  if (error) return (
    <div className="my-content-state">
      <p role="alert">{error}</p>
      <button type="button" className="my-content-button" onClick={() => { setError(''); setRetry(value => value + 1) }}>Retry</button>
    </div>
  )

  if (!data) return <p role="status">Loading your {tab}...</p>
  const { items, total } = data
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  return (
    <>
      {items.length ? (
        <ul className="my-content-list">
          {items.map(item => (
            <li key={item.id}>
              <Link className="my-content-card"
                to={`/${tab === 'posts' ? 'forum' : 'lobby'}/${encodeURIComponent(item.id)}`}
                state={{ from: returnTo }} aria-labelledby={`content-title-${item.id}`}>
                <h2 id={`content-title-${item.id}`}>{item.title}</h2>
                <p className="my-content-date">Created <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString()}</time></p>
                <p className="my-content-preview">{item.preview || 'No description provided.'}</p>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="my-content-state" role="status">
          <h2>{total > 0 ? 'No items on this page' : tab === 'posts' ? 'No published posts yet' : 'No hosted lobbies yet'}</h2>
          <p>{total > 0 ? 'Your content may have changed. Return to the first page.' : tab === 'posts' ? 'Posts you publish in the Forum will appear here.' : 'Lobbies you create will appear here. Lobbies you only join are not included.'}</p>
          {page > 1 && <button className="my-content-button" type="button" onClick={() => changePage(1)}>First page</button>}
        </div>
      )}
      {(totalPages > 1 || page > 1) && (
        <nav className="my-content-pagination" aria-label="Content pagination">
          <button className="my-content-button" type="button" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous</button>
          <span>Page {page} · {total} {tab}</span>
          <button className="my-content-button" type="button" disabled={page >= totalPages} onClick={() => changePage(page + 1)}>Next</button>
        </nav>
      )}
    </>
  )
}

function MyContentPage({ user, token }) {
  const location = useLocation()
  const [, setParams] = useSearchParams()
  const { tab, page } = myContentLocation(location.search)
  const [pages] = useState(() => new Map())
  const [draftFilter, setDraftFilter] = useState('all')
  const returnTo = `/my-content?tab=${tab}&page=${page}`
  const changePage = value => setParams({ tab, page: String(value) })

  function switchTabWithKeyboard(event) {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const index = TABS.findIndex(([value]) => value === tab)
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1
      : (index + (event.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length
    const next = TABS[nextIndex][0]
    setParams({ tab: next })
    document.getElementById(`my-content-tab-${next}`)?.focus()
  }

  return (
    <section className="my-content-page page-enter" aria-labelledby="my-content-title">
      <header className="my-content-heading">
        <Link className="my-content-back" to="/profile" aria-label="Back to Profile"><ArrowLeft size={20} aria-hidden="true" /></Link>
        <h1 id="my-content-title">My Content</h1>
        <div className="my-content-actions">
          <ContentCreateAction key={tab} tab={tab} returnTo={returnTo} />
        </div>
      </header>
      <div className="my-content-tabs" style={{ '--tab-index': TABS.findIndex(([value]) => tab === value) }} role="tablist" aria-label="My Content">
        {TABS.map(([value, label]) => (
          <Link key={value} id={`my-content-tab-${value}`} role="tab" aria-selected={tab === value}
            aria-controls="my-content-panel" tabIndex={tab === value ? 0 : -1}
            onKeyDown={switchTabWithKeyboard} to={`/my-content?tab=${value}`}>{label}</Link>
        ))}
      </div>
      <section key={tab} id="my-content-panel" role="tabpanel" aria-labelledby={`my-content-tab-${tab}`} tabIndex={0}>
        {tab === 'drafts' ? <DraftList userId={user.id} filter={draftFilter} setFilter={setDraftFilter} /> : (
          <ContentList key={returnTo}
            tab={tab} page={page} token={token} changePage={changePage}
            pages={pages} returnTo={returnTo} />
        )}
      </section>
    </section>
  )
}

export default function MyContent() {
  const { user, token, isAuthenticated } = useAuth()
  if (!isAuthenticated || !token) return <Navigate to="/signin" replace />
  return <MyContentPage key={`${user.id}:${token}`} user={user} token={token} />
}
