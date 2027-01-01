import {peerKey, peerUser} from './entities';

export function addChannelWithMonoforum(world, {title, creator, members = [], username, broadcastMessagesAllowed = true} = {}) {
  const channel = world.addChannel({title, creator, members, username});
  const monoforum = world.addChat('monoforum', {
    title,
    creator,
    members: [creator, ...members]
  });
  monoforum.linkedMonoforumId = channel.id;
  monoforum.threadReads = new Map();
  channel.linkedMonoforumId = monoforum.id;
  channel.broadcastMessagesAllowed = !!broadcastMessagesAllowed;
  return {channel, monoforum};
}

export function saveMessage(world, userId, {savedPeer, text, date, pinned = false} = {}) {
  const targetSavedPeer = savedPeer ?? peerUser(userId);
  const {message} = world.send(userId, peerUser(userId), {
    text,
    savedPeerId: targetSavedPeer,
    date
  });
  if(pinned) {
    setSavedDialogPinned(world, userId, targetSavedPeer, true, {notify: false});
  }
  return message;
}

export function pinnedSavedOrder(world, userId) {
  const account = world.account(userId);
  account.pinnedSavedOrder ??= [];
  return account.pinnedSavedOrder;
}

export function setSavedDialogPinned(world, userId, peer, pinned, {notify = true} = {}) {
  const order = pinnedSavedOrder(world, userId);
  const pk = peerKey(peer);
  const idx = order.indexOf(pk);
  if(idx !== -1) {
    order.splice(idx, 1);
  }
  if(pinned) {
    order.unshift(pk);
  }
  if(notify) {
    world.publish(userId, {
      _: 'updateSavedDialogPinned',
      pFlags: pinned ? {pinned: true} : {},
      peer: {_: 'dialogPeer', peer}
    });
  }
}

export function reorderSavedDialogPins(world, userId, peers, {notify = true} = {}) {
  const order = pinnedSavedOrder(world, userId);
  order.splice(0, order.length, ...peers.map(peerKey));
  if(notify) {
    world.publish(userId, {
      _: 'updatePinnedSavedDialogs',
      pFlags: {},
      order: peers.map((peer) => ({_: 'dialogPeer', peer}))
    });
  }
}

export function monoforumThreadReadState(mono, viewerId, threadPeer) {
  mono.threadReads ??= new Map();
  const key = `${viewerId}:${peerKey(threadPeer)}`;
  let state = mono.threadReads.get(key);
  if(!state) {
    state = {readInbox: 0, readOutbox: 0, unreadMark: false};
    mono.threadReads.set(key, state);
  }
  return state;
}

export function savedMessagesForPeer(world, userId, savedPeer) {
  const myKey = peerKey(peerUser(userId));
  const targetKey = peerKey(savedPeer);
  return world.history(userId, peerUser(userId)).filter((m) => {
    const key = peerKey(m.savedPeerId ?? peerUser(userId));
    return key === targetKey && peerKey(m.peer) === myKey;
  });
}

export function monoforumMessagesForPeer(world, mono, threadPeer) {
  const targetKey = peerKey(threadPeer);
  return mono.messages
  .filter((m) => !m.action || m.action._ !== 'messageActionChannelCreate')
  .filter((m) => peerKey(m.savedPeerId) === targetKey)
  .slice()
  .sort((a, b) => b.id - a.id);
}

function newestFirst(a, b) {
  return b.topMessage.date - a.topMessage.date || b.topMessage.id - a.topMessage.id;
}

export function savedDialogsList(world, userId) {
  const byKey = new Map();
  for(const m of world.history(userId, peerUser(userId))) {
    if(peerKey(m.peer) !== peerKey(peerUser(userId))) {
      continue;
    }
    const sp = m.savedPeerId ?? peerUser(userId);
    const pk = peerKey(sp);
    if(!byKey.has(pk)) {
      byKey.set(pk, {peer: sp, topMessage: m});
    }
  }
  const pinned = pinnedSavedOrder(world, userId);
  const rank = (pk) => {
    const idx = pinned.indexOf(pk);
    return idx === -1 ? pinned.length : idx;
  };
  return [...byKey.entries()]
  .sort(([ak, a], [bk, b]) => {
    const ap = pinned.includes(ak) ? 1 : 0;
    const bp = pinned.includes(bk) ? 1 : 0;
    if(ap !== bp) return bp - ap;
    if(ap) return rank(ak) - rank(bk);
    return newestFirst(a, b);
  })
  .map(([pk, {peer, topMessage}]) => ({
    topMessage,
    dialog: {
      _: 'savedDialog',
      pFlags: {...(pinned.includes(pk) && {pinned: true})},
      peer,
      top_message: topMessage.id
    }
  }));
}

export function monoforumDialogsList(world, viewerId, mono) {
  const byKey = new Map();
  for(const m of mono.messages.slice().sort((a, b) => b.id - a.id)) {
    if(!m.savedPeerId) {
      continue;
    }
    const pk = peerKey(m.savedPeerId);
    if(!byKey.has(pk)) {
      byKey.set(pk, {peer: m.savedPeerId, topMessage: m});
    }
  }
  return [...byKey.values()]
  .sort(newestFirst)
  .map((entry) => {
    const state = monoforumThreadReadState(mono, viewerId, entry.peer);
    const threadMsgs = monoforumMessagesForPeer(world, mono, entry.peer);
    const unreadCount = threadMsgs.filter((m) => m.id > state.readInbox && m.fromId !== viewerId && !m.action).length;
    const dialog = {
      _: 'monoForumDialog',
      pFlags: {...(state.unreadMark && {unread_mark: true})},
      peer: entry.peer,
      top_message: entry.topMessage.id,
      read_inbox_max_id: state.readInbox,
      read_outbox_max_id: state.readOutbox,
      unread_count: unreadCount,
      unread_reactions_count: 0
    };
    return {dialog, topMessage: entry.topMessage};
  });
}
