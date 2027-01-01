import {BACKEND_EVENTS} from '@backend/contract/events';
import {makeMemoryMessage} from '../entities';

export function readMemoryHistory(store, events, peerId, maxId, messageIds) {
  const dialog = store.dialogs.get(peerId);
  const selected = messageIds && new Set(messageIds);
  const target = selected ? Math.max(0, ...selected) : maxId ?? dialog?.topMessageId ?? 0;
  const messages = store.getMessagesMap(peerId);
  let changed = false;
  for(const [id, message] of messages) {
    if(message.flags.unread && (selected ? selected.has(id) : id <= target)) {
      messages.set(id, makeMemoryMessage({...message, flags: {...message.flags, unread: false}}));
      changed = true;
    }
  }
  const unreadCount = [...messages.values()].filter((m) => !m.flags.outgoing && m.flags.unread).length;
  const updated = store.ensureDialog(peerId, {
    readInboxMaxId: Math.max(dialog?.readInboxMaxId ?? 0, target),
    unreadCount,
    flags: {...dialog?.flags, unreadMark: false}
  });
  if(changed || dialog?.flags.unreadMark || dialog?.unreadCount !== unreadCount) {
    events.dispatch(BACKEND_EVENTS.DIALOG_UNREAD, {dialog: updated});
  }
  return updated;
}
