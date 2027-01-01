/** Pinning state and updates for private chats, basic groups, and channels. */

export function pinMessage(world, userId, peer, id, {unpin = false, pmOneside = false, error} = {}) {
  const original = world.message(userId, peer, id);
  if(!original) {
    throw error('MESSAGE_ID_INVALID');
  }

  if(world.isChannel(peer)) {
    const chat = world.chats.get(peer.channel_id);
    original.pinned = !unpin;
    chat.pinnedMsgId = unpin ? world.history(userId, peer).find((m) => m.pinned)?.id : original.id;
    const update = {
      _: 'updatePinnedChannelMessages',
      pFlags: {...(!unpin && {pinned: true})},
      channel_id: chat.id,
      messages: [original.id],
      pts: ++chat.pts,
      pts_count: 1
    };
    world.publishToChannel(chat, update);
    return [update];
  }

  let ownUpdate;
  for(const [accountId, account] of world.accounts) {
    if(pmOneside && accountId !== userId) {
      continue;
    }
    const copies = account.messages.filter((message) => message.uid === original.uid);
    if(!copies.length) {
      continue;
    }
    for(const copy of copies) {
      copy.pinned = !unpin;
      const state = world.dialogState(accountId, copy.peer);
      state.pinnedMsgId = unpin ? world.history(accountId, copy.peer).find((m) => m.pinned)?.id : copy.id;
    }
    const update = world.log(accountId, {
      _: 'updatePinnedMessages',
      pFlags: {...(!unpin && {pinned: true})},
      peer: copies[0].peer,
      messages: copies.map((copy) => copy.id),
      pts: ++account.pts,
      pts_count: 1
    });
    if(accountId === userId) {
      ownUpdate = update;
    }
    world.publish(accountId, update);
  }
  return ownUpdate ? [ownUpdate] : [];
}

export function unpinAllMessages(world, userId, peer, {topMsgId} = {}) {
  const pinned = world.history(userId, peer).filter((message) =>
    message.pinned && (topMsgId === undefined || message.topicId === topMsgId)
  );
  if(!pinned.length) {
    const pts = world.isChannel(peer) ? world.chats.get(peer.channel_id).pts : world.account(userId).pts;
    return {pts, ptsCount: 0};
  }

  const ids = pinned.map((message) => message.id);
  if(world.isChannel(peer)) {
    const chat = world.chats.get(peer.channel_id);
    pinned.forEach((message) => {
      message.pinned = false;
    });
    chat.pinnedMsgId = world.history(userId, peer).find((m) => m.pinned)?.id;
    world.publishToChannel(chat, {
      _: 'updatePinnedChannelMessages',
      pFlags: {},
      channel_id: chat.id,
      messages: ids,
      pts: ++chat.pts,
      pts_count: 1
    });
    return {pts: chat.pts, ptsCount: 1};
  }

  const uids = new Set(pinned.map((message) => message.uid));
  let result = {pts: world.account(userId).pts, ptsCount: 0};
  for(const [accountId, account] of world.accounts) {
    const copies = account.messages.filter((message) => uids.has(message.uid));
    if(!copies.length) {
      continue;
    }
    copies.forEach((copy) => {
      copy.pinned = false;
    });
    world.dialogState(accountId, copies[0].peer).pinnedMsgId = undefined;
    const update = world.log(accountId, {
      _: 'updatePinnedMessages',
      pFlags: {},
      peer: copies[0].peer,
      messages: copies.map((copy) => copy.id),
      pts: ++account.pts,
      pts_count: 1
    });
    if(accountId === userId) {
      result = {pts: account.pts, ptsCount: 1};
    }
    world.publish(accountId, update);
  }
  return result;
}
