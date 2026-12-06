import { useEffect, useRef } from 'react'
import { useChat } from '../context/chatContext.js'
import { useNotifications } from './notifications/useNotifications.js'

export default function LobbyInvitationNotifications() {
  const { chatConversations } = useChat()
  const { addNotification } = useNotifications()
  const seen = useRef(new Set())
  useEffect(() => {
    for (const conversation of chatConversations) {
      for (const id of conversation.unreadInvitationIds || []) {
        if (seen.current.has(id)) continue
        seen.current.add(id)
        addNotification({ id: `lobby-invite-${id}`, type: 'info', title: 'New lobby invitation', message: `${conversation.username} invited you to a lobby. Open Messages to join.`, duration: 8000 })
      }
    }
  }, [chatConversations, addNotification])
  return null
}
