import {peerKey, peerUser} from './entities';

export function sendTyping(world, fromUser, target, {cancel = false} = {}) {
  const action = {_: cancel ? 'sendMessageCancelAction' : 'sendMessageTypingAction'};
  if(target.peer) {
    const update = target.kind === 'group' ?
      {_: 'updateChatUserTyping', chat_id: target.id, from_id: peerUser(fromUser.id), action} :
      {_: 'updateChannelUserTyping', channel_id: target.id, from_id: peerUser(fromUser.id), action};
    target.members.forEach((userId) => userId !== fromUser.id && world.publish(userId, update));
    return;
  }

  world.publish(target.id, {_: 'updateUserTyping', user_id: fromUser.id, action});
}

export function renameUser(world, user, {firstName, lastName = '', username}, {viaUpdateUser = false} = {}) {
  user.firstName = firstName;
  user.lastName = lastName || undefined;
  if(username !== undefined) {
    user.username = username || undefined;
  }
  const update = viaUpdateUser ? {_: 'updateUser', user_id: user.id} : {
    _: 'updateUserName',
    user_id: user.id,
    first_name: user.firstName,
    last_name: user.lastName ?? '',
    usernames: user.username ? [{_: 'username', pFlags: {active: true}, username: user.username}] : []
  };
  world.accounts.forEach((_, accountId) => {
    accountId !== user.id && world.publish(accountId, update);
  });
}

export function kickFromChannel(world, chat, user) {
  chat.members.delete(user.id);
  chat.banned ??= new Map();
  chat.banned.set(user.id, {rights: {_: 'chatBannedRights', pFlags: {view_messages: true}, until_date: 0x7fffffff}});
}

export function pinnedOrder(world, userId, folderId = 0) {
  const account = world.account(userId);
  let order = account.pinnedOrders.get(folderId);
  if(!order) {
    order = [];
    account.pinnedOrders.set(folderId, order);
  }
  return order;
}

export function setPinned(world, userId, peer, pinned, {notify = true} = {}) {
  const state = world.dialogState(userId, peer);
  const order = pinnedOrder(world, userId, state.folderId);
  const key = peerKey(peer);
  const idx = order.indexOf(key);
  if(idx !== -1) {
    order.splice(idx, 1);
  }
  state.pinned = !!pinned;
  if(pinned) {
    order.unshift(key);
  }
  if(notify) {
    world.publish(userId, {
      _: 'updateDialogPinned',
      pFlags: pinned ? {pinned: true} : {},
      folder_id: state.folderId,
      peer: {_: 'dialogPeer', peer}
    });
  }
}

export function reorderPinned(world, userId, folderId, peers, {force = true, notify = true} = {}) {
  const order = pinnedOrder(world, userId, folderId);
  const keys = peers.map(peerKey);
  if(force) {
    const keep = new Set(keys);
    for(const dialog of world.account(userId).dialogs.values()) {
      if(dialog.folderId === folderId && dialog.pinned && !keep.has(peerKey(dialog.peer))) {
        dialog.pinned = false;
      }
    }
  }
  for(const peer of peers) {
    const state = world.dialogState(userId, peer);
    state.folderId = folderId;
    state.pinned = true;
  }
  order.splice(0, order.length, ...keys);
  if(notify) {
    world.publish(userId, {
      _: 'updatePinnedDialogs',
      pFlags: {},
      folder_id: folderId,
      order: peers.map((peer) => ({_: 'dialogPeer', peer}))
    });
  }
}

export function setNotifySettings(world, userId, peer, settings, {notify = true} = {}) {
  const notifySettings = {
    _: 'peerNotifySettings',
    pFlags: {},
    ...(settings.show_previews !== undefined && {show_previews: settings.show_previews}),
    ...(settings.silent !== undefined && {silent: settings.silent}),
    ...(settings.mute_until !== undefined && {mute_until: settings.mute_until}),
    ...(settings.sound !== undefined && {sound: settings.sound}),
    ...(settings.stories_muted !== undefined && {stories_muted: settings.stories_muted}),
    ...(settings.stories_hide_sender !== undefined && {stories_hide_sender: settings.stories_hide_sender}),
    ...(settings.stories_sound !== undefined && {stories_sound: settings.stories_sound})
  };
  if(typeof peer === 'string') {
    const account = world.account(userId);
    account.peerTypeNotify ??= {};
    account.peerTypeNotify[peer] = notifySettings;
    if(notify) {
      world.publish(userId, {
        _: 'updateNotifySettings',
        peer: {_: peer},
        notify_settings: notifySettings
      });
    }
    return notifySettings;
  }
  const state = world.dialogState(userId, peer);
  const isCommunity = peer._ === 'peerChannel' && world.chats.get(peer.channel_id)?.kind === 'community';
  state.notifySettings = notifySettings;
  if(notify) {
    world.publish(userId, {
      _: 'updateNotifySettings',
      peer: isCommunity ? {_: 'notifyCommunity', community_id: peer.channel_id} : {_: 'notifyPeer', peer},
      notify_settings: state.notifySettings
    });
  }
  return state.notifySettings;
}

export function getPeerTypeNotifySettings(world, userId, type) {
  return world.account(userId).peerTypeNotify?.[type] ?? {_: 'peerNotifySettings', pFlags: {}, show_previews: true};
}

export function setUnreadMark(world, userId, peer, unread, {notify = true} = {}) {
  const state = world.dialogState(userId, peer);
  state.unreadMark = !!unread;
  if(notify) {
    world.publish(userId, {
      _: 'updateDialogUnreadMark',
      pFlags: state.unreadMark ? {unread: true} : {},
      peer: {_: 'dialogPeer', peer}
    });
  }
}

export function moveToFolder(world, userId, peer, folderId, {notify = true} = {}) {
  const state = world.dialogState(userId, peer);
  const oldFolderId = state.folderId;
  if(oldFolderId !== folderId) {
    const oldOrder = pinnedOrder(world, userId, oldFolderId);
    const idx = oldOrder.indexOf(peerKey(peer));
    if(idx !== -1) {
      oldOrder.splice(idx, 1);
    }
    state.pinned = false;
  }
  state.folderId = folderId;
  const account = world.account(userId);
  const update = world.log(userId, {
    _: 'updateFolderPeers',
    folder_peers: [{_: 'folderPeer', peer, folder_id: folderId}],
    pts: ++account.pts,
    pts_count: 1
  });
  if(notify) {
    world.publish(userId, update);
  }
  return update;
}

export function globalPrivacy(world, userId) {
  const account = world.account(userId);
  account.globalPrivacy ??= {_: 'globalPrivacySettings', pFlags: {}};
  return account.globalPrivacy;
}

export function setGlobalPrivacy(world, userId, settings) {
  const account = world.account(userId);
  account.globalPrivacy = {
    _: 'globalPrivacySettings',
    pFlags: {...(settings?.pFlags || {})},
    ...(settings?.noncontact_peers_paid_stars !== undefined && {noncontact_peers_paid_stars: settings.noncontact_peers_paid_stars}),
    ...(settings?.disallowed_gifts !== undefined && {disallowed_gifts: settings.disallowed_gifts})
  };
  return account.globalPrivacy;
}

export function addStory(world, author, {notify = true} = {}) {
  const account = world.account(author.id);
  account.stories ??= [];
  const story = {
    _: 'storyItem',
    pFlags: {},
    id: account.stories.length + 1,
    date: ++world.now,
    expire_date: world.now + 86400,
    media: {_: 'messageMediaPhoto', pFlags: {}, photo: {_: 'photoEmpty', id: 0}}
  };
  account.stories.push(story);
  if(notify) {
    const peer = peerUser(author.id);
    world.accounts.forEach((_, accountId) => {
      if(accountId !== author.id) {
        world.publish(accountId, {_: 'updateStory', peer, story});
      }
    });
  }
  return story;
}

export function toInputPeer(world, viewerId, peer) {
  if(peer?._?.startsWith('inputPeer')) return peer;
  if(peer?._ === 'peerUser') {
    return peer.user_id === viewerId ?
      {_: 'inputPeerSelf'} :
      {_: 'inputPeerUser', user_id: peer.user_id, access_hash: world.accessHash(viewerId, peer.user_id)};
  }
  if(peer?._ === 'peerChat') {
    return {_: 'inputPeerChat', chat_id: peer.chat_id};
  }
  if(peer?._ === 'peerChannel') {
    return {_: 'inputPeerChannel', channel_id: peer.channel_id, access_hash: world.accessHash(viewerId, peer.channel_id)};
  }
  throw new Error(`Unexpected peer: ${peer?._}`);
}

export function dialogFilters(world, userId) {
  const account = world.account(userId);
  account.filters ??= [];
  return account.filters;
}

export function suggestedFilters(world, userId) {
  const account = world.account(userId);
  account.suggestedFilters ??= [];
  return account.suggestedFilters;
}

function buildDialogFilter(world, userId, id, spec) {
  return {
    _: spec._ || 'dialogFilter',
    pFlags: {...(spec.pFlags || {})},
    id,
    title: typeof spec.title === 'string' ?
      {_: 'textWithEntities', text: spec.title, entities: []} :
      (spec.title ?? {_: 'textWithEntities', text: '', entities: []}),
    ...(spec.emoticon !== undefined && {emoticon: spec.emoticon}),
    ...(spec.color !== undefined && {color: spec.color}),
    pinned_peers: (spec.pinned_peers ?? []).map((peer) => toInputPeer(world, userId, peer)),
    include_peers: (spec.include_peers ?? []).map((peer) => toInputPeer(world, userId, peer)),
    ...(spec._ !== 'dialogFilterChatlist' && {
      exclude_peers: (spec.exclude_peers ?? []).map((peer) => toInputPeer(world, userId, peer))
    })
  };
}

export function setDialogFilter(world, userId, id, spec, {notify = true, notifyList = false} = {}) {
  const list = dialogFilters(world, userId);
  const idx = list.findIndex((item) => item.id === id);
  if(!spec) {
    if(idx !== -1) {
      list.splice(idx, 1);
    }
    if(notify) {
      world.publish(userId, notifyList ? {_: 'updateDialogFilters'} : {_: 'updateDialogFilter', id});
    }
    return undefined;
  }

  const filter = buildDialogFilter(world, userId, id, spec);
  if(idx !== -1) {
    list[idx] = filter;
  } else {
    list.push(filter);
  }
  if(notify) {
    world.publish(userId, notifyList ? {_: 'updateDialogFilters'} : {_: 'updateDialogFilter', id, filter});
  }
  return filter;
}

export function addSuggestedFilter(world, userId, id, spec, description = '') {
  const filter = buildDialogFilter(world, userId, id, spec);
  suggestedFilters(world, userId).push({_: 'dialogFilterSuggested', filter, description});
  return filter;
}

export function reorderDialogFilters(world, userId, order, {notify = true, notifyList = false} = {}) {
  const list = dialogFilters(world, userId);
  const byId = new Map(list.map((filter) => [filter.id, filter]));
  const next = [];
  for(const id of order) {
    const filter = byId.get(id);
    if(filter) {
      next.push(filter);
      byId.delete(id);
    }
  }
  next.push(...byId.values());
  list.splice(0, list.length, ...next);
  if(notify) {
    world.publish(userId, notifyList ? {_: 'updateDialogFilters'} : {_: 'updateDialogFilterOrder', order});
  }
  return list;
}

export function setPromoData(world, userId, {peer, psaType, psaMessage, pendingSuggestions = [], dismissedSuggestions = []} = {}) {
  const account = world.account(userId);
  account.promoData = {
    peer,
    psaType,
    psaMessage,
    pendingSuggestions: [...pendingSuggestions],
    dismissedSuggestions: [...dismissedSuggestions]
  };
  return account.promoData;
}

export function normalizeChatlistSlug(raw = '') {
  return String(raw).trim().replace(/^https?:\/\/t\.me\/(?:addlist\/|\+)?/, '');
}

export function chatlistInvitesMap(world) {
  world.chatlistInvites ??= new Map();
  return world.chatlistInvites;
}

export function inviteView(invite) {
  return {
    _: 'exportedChatlistInvite',
    pFlags: {},
    title: invite.title,
    url: invite.url,
    peers: [...invite.peers]
  };
}

export function isPeerShareableInChatlist(world, userId, peer) {
  if(peer._ === 'peerUser') {
    return false;
  }
  const chat = world.chats.get(peer.channel_id ?? peer.chat_id);
  if(!chat) {
    return false;
  }
  if(chat.username) {
    return true;
  }
  return chat.creatorId === userId || !!chat.admins?.get(userId)?.invite_links;
}

export function updateChatlistInvitePeers(world, slug, peers, {title} = {}) {
  const invite = chatlistInvitesMap(world).get(normalizeChatlistSlug(slug));
  if(!invite) {
    return undefined;
  }
  if(peers) {
    invite.peers = [...peers];
  }
  if(title !== undefined) {
    invite.title = title;
  }
  return invite;
}
