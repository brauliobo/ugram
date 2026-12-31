export const COMMON_EVENT_NAMES = new Set([
  'language_change',
  'settings_updated',
  'theme_changed',
  'theme_change',
  'background_change',
  'logging_out',
  'notification_count_update',
  'account_logged_in',
  'notification_cancel',
  'notification_cancel_up_to',
  'toggle_using_passcode'
]);

export function parseDialogListKey(key) {
  const separator = key.indexOf(':');
  return {key: key.slice(separator + 1), kind: key.slice(0, separator)};
}

export function clearAccountKeyedMap(map, accountNumber, peerId, topicId) {
  if(!map || !map.size) {
    return;
  }
  if(accountNumber === undefined && peerId === undefined) {
    map.clear();
    return;
  }
  const accountPrefix = accountNumber === undefined ? '' : `${accountNumber}:`;
  if(peerId !== undefined && topicId !== undefined) {
    if(accountNumber === undefined) {
      const suffix = `:${peerId}:${topicId}`;
      for(const key of map.keys()) {
        if(key.endsWith(suffix)) {
          map.delete(key);
        }
      }
    } else {
      map.delete(`${accountPrefix}${peerId}:${topicId}`);
    }
    return;
  }
  const targetPrefix = peerId !== undefined ? `${accountPrefix}${peerId}:` : accountPrefix;
  for(const key of map.keys()) {
    if(accountNumber === undefined && peerId !== undefined) {
      if(key.includes(`:${peerId}:`)) {
        map.delete(key);
      }
    } else if(key.startsWith(targetPrefix)) {
      map.delete(key);
    }
  }
}
