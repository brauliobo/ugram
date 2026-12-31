import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import backend from '@backend';

export function readLocalDialogsPage(dialogs, {indexKey, limit, offsetIndex} = {}) {
  if(!dialogs?.length) return;
  const sorted = dialogs.slice().sort((left, right) => (getDialogIndex(right, indexKey) || 0) - (getDialogIndex(left, indexKey) || 0));
  let start = 0;
  if(offsetIndex != null) {
    start = sorted.findIndex((dialog) => (getDialogIndex(dialog, indexKey) || 0) < offsetIndex);
    if(start < 0) return {count: sorted.length, dialogs: [], isEnd: true};
  }
  const page = sorted.slice(start, start + (limit || sorted.length));
  return {count: sorted.length, dialogs: page, isEnd: start + page.length >= sorted.length};
}

export function readForumUnreadCount(topics) {
  const dialogs = (topics || []).slice(0, 20);
  return {
    count: dialogs.reduce((count, dialog) => count + +!!dialog.unread_count, 0),
    hasUnmuted: dialogs.some((dialog) => dialog.unread_count && !backend.model.notification.isMuted(dialog.notify_settings))
  };
}
