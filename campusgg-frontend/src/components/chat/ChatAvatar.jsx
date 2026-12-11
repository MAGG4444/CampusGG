import { useState } from 'react'

function ChatAvatar({ name, avatar, userId, profilePictureVersion, online, size = 'medium' }) {
  const picture = profilePictureVersion && userId ? `${import.meta.env.VITE_API_URL || 'http://localhost:3000'}/users/${encodeURIComponent(userId)}/avatar?v=${encodeURIComponent(profilePictureVersion)}` : avatar
  const [failedPicture, setFailedPicture] = useState(null)
  const initials = (name || '').trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase() || '?'

  return (
    <span className={`chat-avatar chat-avatar-${size}`} role={typeof online === 'boolean' ? 'img' : undefined} aria-hidden={typeof online !== 'boolean'} aria-label={online === true ? 'Online' : online === false ? 'Offline' : undefined}>
      {picture && failedPicture !== picture ? <img src={picture} alt="" onError={() => setFailedPicture(picture)} /> : initials}
      {typeof online === 'boolean' && <span className={online ? 'chat-presence chat-presence-online' : 'chat-presence'} />}
    </span>
  )
}

export default ChatAvatar
