import { Injectable, Logger } from '@nestjs/common';

type ChangeEvent =
  | 'direct-messages:changed'
  | 'connections:changed'
  | 'forum-notifications:changed';
type Listener = (
  users: readonly string[],
  event: ChangeEvent,
  notificationId?: string,
) => void;

@Injectable()
export class DirectMessageEvents {
  private readonly listeners = new Set<Listener>();
  private readonly logger = new Logger(DirectMessageEvents.name);

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  publish(sender: string, recipient: string, event: ChangeEvent = 'direct-messages:changed'): void {
    const users = [...new Set([sender.toLowerCase(), recipient.toLowerCase()])];
    this.emit(users, event);
  }

  publishForumNotifications(recipient: string, notificationId: string): void {
    this.emit([recipient.toLowerCase()], 'forum-notifications:changed', notificationId);
  }

  private emit(users: readonly string[], event: ChangeEvent, notificationId?: string): void {
    for (const listener of this.listeners) {
      try {
        if (notificationId) listener(users, event, notificationId);
        else listener(users, event);
      } catch (error) {
        this.logger.warn(
          `Direct message notification failed: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }
  }
}
