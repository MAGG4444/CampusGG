import { request } from './request.js'

export const forumNotificationsPath = '/forum/notifications'

export function getForumNotification(token, id, signal) {
  return request(`${forumNotificationsPath}/${encodeURIComponent(id)}`, { token, signal })
}

export function markForumNotificationRead(token, id) {
  return request(`${forumNotificationsPath}/${encodeURIComponent(id)}/read`, {
    token, method: 'PATCH', keepalive: true,
  })
}
