import backend from '@backend';

export function readLocalDialogsPage(dialogs, {indexKey, limit, offsetIndex} = {}) {
  if(!dialogs?.length) return;
  const sorted = dialogs.slice().sort((left, right) => (backend.model.dialog.getIndex(right, indexKey) || 0) - (backend.model.dialog.getIndex(left, indexKey) || 0));
  let start = 0;
  if(offsetIndex != null) {
    start = sorted.findIndex((dialog) => (backend.model.dialog.getIndex(dialog, indexKey) || 0) < offsetIndex);
    if(start < 0) return {count: sorted.length, dialogs: [], isEnd: true};
  }
  const page = sorted.slice(start, start + (limit || sorted.length));
  return {count: sorted.length, dialogs: page, isEnd: start + page.length >= sorted.length};
}

export function readForumUnreadCount(topics) {
  const dialogs = (topics || []).slice(0, 20);
  return {
    count: dialogs.reduce((count, dialog) => count + +!!backend.model.dialog.unreadCount(dialog), 0),
    hasUnmuted: dialogs.some((dialog) => backend.model.dialog.unreadCount(dialog) && !backend.model.notification.isMuted(backend.model.dialog.notifySettings(dialog)))
  };
}
