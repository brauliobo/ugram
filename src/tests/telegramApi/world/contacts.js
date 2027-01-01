/** Contact, block-list, and peer-settings state kept per account in WeakMaps so `world.js` stays unchanged. */

const blockedByAccount = new WeakMap();
const hiddenStoriesByAccount = new WeakMap();
const settingsByAccount = new WeakMap();

function accountMap(store, world, me) {
  let byMe = store.get(world);
  if(!byMe) {
    byMe = new Map();
    store.set(world, byMe);
  }
  let entry = byMe.get(me);
  if(!entry) {
    entry = new Map();
    byMe.set(me, entry);
  }
  return entry;
}

export function isUserBlocked(world, me, peerId) {
  return accountMap(blockedByAccount, world, me).has(String(peerId));
}

export function setPeerBlocked(world, me, key, blocked, myStoriesFrom = false) {
  const map = accountMap(myStoriesFrom ? hiddenStoriesByAccount : blockedByAccount, world, me);
  if(blocked) {
    map.set(key, {blocked: true, myStoriesFrom: !!myStoriesFrom});
  } else {
    map.delete(key);
  }
}

export function getBlockedEntries(world, me) {
  return [...accountMap(blockedByAccount, world, me), ...accountMap(hiddenStoriesByAccount, world, me)];
}

export function getPeerSettings(world, me, key) {
  const stored = accountMap(settingsByAccount, world, me).get(key);
  if(stored) return stored;
  if(key.startsWith('peerUser:')) {
    const userId = Number(key.slice('peerUser:'.length));
    const peerSettings = world.users.get(userId)?.peerSettings;
    if(peerSettings) return peerSettings;
  }
  return {_: 'peerSettings', pFlags: {}};
}

export function setPeerSettings(world, me, key, pFlags, extra = {}) {
  const settings = {_: 'peerSettings', pFlags: {...pFlags}, ...extra};
  accountMap(settingsByAccount, world, me).set(key, settings);
  return settings;
}

export function findByUsername(world, username) {
  const normalized = username.replace(/^@/, '').toLowerCase();
  for(const user of world.users.values()) {
    if(user.username?.toLowerCase() === normalized ||
      user.usernames?.some((u) => u.username.toLowerCase() === normalized)) {
      return {kind: 'user', entity: user};
    }
  }
  for(const chat of world.chats.values()) {
    if(chat.username?.toLowerCase() === normalized) {
      return {kind: 'chat', entity: chat};
    }
  }
  return undefined;
}
