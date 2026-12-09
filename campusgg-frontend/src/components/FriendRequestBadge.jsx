import CountBadge from './CountBadge.jsx'
import './FriendRequestBadge.css'

export default function FriendRequestBadge({ count }) {
  return <CountBadge count={count} cap={99} className="request-count" />
}
