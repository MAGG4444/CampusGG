import ChatAvatar from './ChatAvatar.jsx'

function ConversationItem({ conversation, selected, onSelect }) {
  return (
    <li>
      <button
        className={`conversation-item ${selected ? 'conversation-item-selected' : ''}`}
        data-conversation-id={conversation.id}
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(conversation.id)}
      >
        <ChatAvatar
          name={conversation.username}
          avatar={conversation.avatar}
        userId={conversation.id}
        profilePictureVersion={conversation.profilePictureVersion}
          online={conversation.online}
        />

        <span className="conversation-copy">
          <span className="conversation-name-row">
            <strong>{conversation.username}</strong>
            <time>{conversation.timestamp}</time>
          </span>
          <span className="conversation-preview-row">
            <span className="conversation-preview">{conversation.lastMessage}</span>
            {conversation.unreadCount > 0 ? (
              <span
                className="conversation-unread"
                aria-label={`${conversation.unreadCount} unread messages`}
              >
                {conversation.unreadCount}
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  )
}

export default ConversationItem
