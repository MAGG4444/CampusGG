import { ArrowLeft } from 'lucide-react'
import ChatAvatar from './ChatAvatar.jsx'

function ChatHeader({ conversation, onBack, titleId = 'active-conversation-title' }) {
  return (
    <header className="active-chat-header">
      <button className="chat-mobile-back" type="button" onClick={onBack} aria-label="Back to conversations">
        <ArrowLeft size={20} strokeWidth={2.2} aria-hidden="true" />
      </button>
      <ChatAvatar
        name={conversation.username}
        avatar={conversation.avatar}
        userId={conversation.id}
        profilePictureVersion={conversation.profilePictureVersion}
        online={conversation.online}
        size="large"
      />
      <div className="active-chat-identity">
        <h2 id={titleId}>{conversation.username}</h2>
        <p>{conversation.handle && `@${conversation.handle.replace(/^@+/, '')}`}</p>
      </div>
    </header>
  )
}

export default ChatHeader
