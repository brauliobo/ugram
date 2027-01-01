import {peerKey, peerUser} from './entities';
import {paymentsWorld} from './payments';

export function reactionsOf(world) {
  let state = world._reactions;
  if(!state) {
    state = {
      available: [],
      top: [],
      recent: [],
      defaultReaction: undefined,
      uniqMax: undefined,
      messages: new Map(),
      paidMessages: new Map(),
      paidPrivacy: new Map()
    };
    world._reactions = state;
  }
  return state;
}
export const MINIMAL_TGS = new Uint8Array([31, 139, 8, 0, 0, 0, 0, 0, 0, 3, 171, 86, 42, 83, 178, 82, 50, 213, 51, 213, 51, 87, 210, 81, 74, 43, 82, 178, 50, 51, 208, 81, 202, 44, 80, 178, 50, 208, 81, 202, 47, 80, 178, 50, 212, 81, 42, 87, 178, 50, 53, 52, 210, 81, 202, 128, 210, 57, 137, 149, 169, 69, 197, 74, 86, 209, 177, 181, 0, 158, 73, 42, 93, 63, 0, 0, 0]);

export const emojiReaction = (emoticon) => ({_: 'reactionEmoji', emoticon});
export const customEmojiReaction = (documentId) => ({_: 'reactionCustomEmoji', document_id: documentId});

export function reactionKey(reaction) {
  if(!reaction) return '';
  if(reaction._ === 'reactionPaid') return 'paid';
  if(reaction._ === 'reactionCustomEmoji') return `custom:${reaction.document_id}`;
  return `emoji:${reaction.emoticon}`;
}

export const sameReaction = (a, b) => reactionKey(a) === reactionKey(b);

function animatedSticker(world, emoji, bytes = MINIMAL_TGS) {
  return world.files.document({
    mimeType: 'application/x-tgsticker',
    bytes,
    attributes: [
      {_: 'documentAttributeImageSize', w: 512, h: 512},
      {_: 'documentAttributeSticker', pFlags: {}, alt: emoji, stickerset: {_: 'inputStickerSetEmpty'}},
      {_: 'documentAttributeFilename', file_name: 'AnimatedSticker.tgs'}
    ]
  });
}

export function enableEffects(world, emojis, animations = []) {
  const documents = [];
  const effects = emojis.map((emoticon, index) => {
    const icon = world.files.sticker(emoticon);
    const animation = animatedSticker(world, emoticon, animations[index]);
    documents.push(icon, animation);
    return {
      _: 'availableEffect',
      pFlags: {},
      id: String(5100000000000000000n + BigInt(index)),
      emoticon,
      static_icon_id: icon.id,
      ...(animations[index] && {effect_animation_id: animation.id}),
      effect_sticker_id: animation.id
    };
  });
  world.effects = {_: 'messages.availableEffects', hash: 1, effects, documents};
}

export function enableReactions(world, {reactions = [], top = [], recent = [], defaultReaction, uniqMax} = {}) {
  const state = reactionsOf(world);
  state.available = reactions.map((item) => {
    const entry = typeof(item) === 'string' ? {emoticon: item, title: item} : item;
    const staticIcon = world.files.sticker(entry.emoticon);
    const selectAnimation = animatedSticker(world, entry.emoticon, entry.bytes);
    return {
      _: 'availableReaction',
      pFlags: {
        ...(entry.inactive && {inactive: true}),
        ...(entry.premium && {premium: true})
      },
      reaction: entry.emoticon,
      title: entry.title ?? entry.emoticon,
      static_icon: staticIcon,
      appear_animation: selectAnimation,
      select_animation: selectAnimation,
      activate_animation: selectAnimation,
      effect_animation: selectAnimation
    };
  });
  state.top = top.map((r) => typeof(r) === 'string' ? emojiReaction(r) : r);
  state.recent = recent.map((r) => typeof(r) === 'string' ? emojiReaction(r) : r);
  state.defaultReaction = typeof(defaultReaction) === 'string' ? emojiReaction(defaultReaction) : defaultReaction;
  state.uniqMax = uniqMax;
  return state;
}

export function setChatReactions(chat, {availableReactions, reactionsLimit, paidReactionsAvailable} = {}) {
  if(availableReactions !== undefined) chat.availableReactions = availableReactions;
  if(reactionsLimit !== undefined) chat.reactionsLimit = reactionsLimit;
  if(paidReactionsAvailable !== undefined) chat.paidReactionsAvailable = paidReactionsAvailable;
}

function messageReactionList(world, message) {
  const {messages} = reactionsOf(world);
  let entries = messages.get(message.uid);
  if(!entries) {
    entries = [];
    messages.set(message.uid, entries);
  }
  return entries;
}

function canSeeReactionList(world, peer) {
  if(peer._ === 'peerUser' || peer._ === 'peerChat') return true;
  const chat = world.chats.get(peer.channel_id);
  return chat?.kind !== 'channel';
}

export function reactionsView(world, viewerId, message, {empty = false} = {}) {
  const {messages, paidMessages} = reactionsOf(world);
  const entries = messages.get(message.uid);
  const paid = paidMessages.get(message.uid);
  if(!entries?.length && !paid?.size) {
    return empty ? {_: 'messageReactions', pFlags: {}, results: []} : undefined;
  }

  const canSeeList = canSeeReactionList(world, message.peer);
  const myEntries = (entries || []).filter((entry) => entry.userId === viewerId);
  const counts = new Map();
  for(const entry of entries || []) {
    const key = reactionKey(entry.reaction);
    let bucket = counts.get(key);
    if(!bucket) {
      bucket = {reaction: entry.reaction, count: 0, chosenOrder: undefined};
      counts.set(key, bucket);
    }
    bucket.count++;
    if(entry.userId === viewerId) {
      bucket.chosenOrder = myEntries.indexOf(entry);
    }
  }

  const results = [...counts.values()]
  .sort((a, b) => b.count - a.count)
  .map(({reaction, count, chosenOrder}) => ({
    _: 'reactionCount',
    pFlags: {},
    reaction,
    count,
    ...(chosenOrder !== undefined && {chosen_order: chosenOrder})
  }));

  let topReactors;
  if(paid?.size) {
    let totalPaid = 0;
    for(const entry of paid.values()) totalPaid += entry.count;
    results.unshift({
      _: 'reactionCount',
      pFlags: {},
      reaction: {_: 'reactionPaid'},
      count: totalPaid
    });
    topReactors = [...paid.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .map(([uid, entry], idx) => ({
      _: 'messageReactor',
      pFlags: {
        ...(idx < 3 && {top: true}),
        ...(uid === viewerId && {my: true}),
        ...(entry.anonymous && {anonymous: true})
      },
      ...(!entry.anonymous && {peer_id: entry.peer ?? peerUser(uid)}),
      count: entry.count
    }));
  }

  const recent = canSeeList && entries?.length ? entries.slice(-3).reverse().map((entry) => ({
    _: 'messagePeerReaction',
    pFlags: {
      ...(entry.userId === viewerId && {my: true}),
      ...(entry.unread && message.fromId === viewerId && entry.userId !== viewerId && {unread: true})
    },
    peer_id: peerUser(entry.userId),
    date: entry.date,
    reaction: entry.reaction
  })) : undefined;

  return {
    _: 'messageReactions',
    pFlags: {...(canSeeList && {can_see_list: true})},
    results,
    ...(recent && {recent_reactions: recent}),
    ...(topReactors && {top_reactors: topReactors})
  };
}

export function hasUnreadReaction(world, userId, message) {
  if(message.fromId !== userId) return false;
  const entries = reactionsOf(world).messages.get(message.uid);
  return !!entries?.some((entry) => entry.unread && entry.userId !== userId);
}

export function unreadReactionsCount(world, userId, peer) {
  return world.history(userId, peer).filter((message) => hasUnreadReaction(world, userId, message)).length;
}

/** Reading a message's contents also reads the reactions to it. */
export function readMessageReactions(world, userId, message) {
  if(message.fromId !== userId) return false;
  let changed = false;
  for(const entry of reactionsOf(world).messages.get(message.uid) ?? []) {
    if(entry.unread && entry.userId !== userId) {
      entry.unread = false;
      changed = true;
    }
  }
  return changed;
}

export function clearUnreadReactions(world, userId, peer) {
  return world.history(userId, peer).filter((message) => readMessageReactions(world, userId, message)).length;
}

export function isReactionAllowed(world, chat, reaction) {
  const state = reactionsOf(world);
  if(reaction._ === 'reactionEmoji') {
    const known = state.available.find((item) => item.reaction === reaction.emoticon && !item.pFlags.inactive);
    if(!known) return false;
  }
  if(!chat) return true;
  const allowed = chat.availableReactions;
  if(!allowed || allowed._ === 'chatReactionsNone') return false;
  if(allowed._ === 'chatReactionsAll') {
    return reaction._ !== 'reactionCustomEmoji' || !!allowed.pFlags?.allow_custom;
  }
  return !!allowed.reactions?.some((item) => sameReaction(item, reaction));
}

export function reactToMessage(world, userId, peer, msgId, nextReactions, {unread = true} = {}) {
  const message = world.message(userId, peer, msgId);
  const entries = messageReactionList(world, message);
  const retained = entries.filter((entry) => entry.userId !== userId);
  const added = nextReactions.map((reaction) => ({
    userId,
    reaction,
    date: ++world.now,
    unread: unread && message.fromId !== userId
  }));
  const updated = [...retained, ...added];
  reactionsOf(world).messages.set(message.uid, updated);

  return publishReactions(world, userId, peer, message);
}

function publishReactions(world, userId, peer, message) {
  const recipients = world.isChannel(peer) ?
    [...world.chats.get(peer.channel_id).members] :
    world.recipients(userId, peer).map(([id]) => id);

  const updateFor = (viewerId) => ({
    _: 'updateMessageReactions',
    peer: peer._ === 'peerUser' ? (viewerId === userId ? peer : peerUser(userId)) : peer,
    msg_id: message.id,
    reactions: reactionsView(world, viewerId, message, {empty: true})
  });

  for(const viewerId of recipients) {
    if(viewerId !== userId) {
      world.publish(viewerId, updateFor(viewerId));
    }
  }
  return updateFor(userId);
}

export function reactionListEntries(world, message, filterReaction) {
  const entries = reactionsOf(world).messages.get(message.uid) || [];
  const list = filterReaction ? entries.filter((entry) => sameReaction(entry.reaction, filterReaction)) : entries;
  return list.slice().reverse();
}

export function configReactionFields(world) {
  const {defaultReaction} = reactionsOf(world);
  return defaultReaction ? {reactions_default: defaultReaction} : {};
}

export function appConfigReactionValues(world) {
  const {uniqMax} = reactionsOf(world);
  const values = [];
  if(uniqMax !== undefined) {
    values.push({_: 'jsonObjectValue', key: 'reactions_uniq_max', value: {_: 'jsonNumber', value: uniqMax}});
  }
  return values;
}

export function setStarsBalance(world, userId, amount) {
  paymentsWorld(world).ledger(userId).starsBalance = amount;
}

export function starsBalance(world, userId) {
  return paymentsWorld(world).ledger(userId).starsBalance;
}

export function chargeStars(world, userId, amount, error) {
  paymentsWorld(world).debitStars(userId, amount, {notify: false}, error);
  return {
    _: 'updateStarsBalance',
    balance: {_: 'starsAmount', amount: starsBalance(world, userId), nanos: 0}
  };
}

function resolvePaidPrivacy(world, userId, privacy, error) {
  const effective = privacy ?? reactionsOf(world).paidPrivacy.get(userId) ?? {_: 'paidReactionPrivacyDefault'};
  if(effective._ === 'paidReactionPrivacyAnonymous') {
    return {anonymous: true, peer: undefined};
  }
  if(effective._ === 'paidReactionPrivacyPeer') {
    return {anonymous: false, peer: world.peerFromInput(userId, effective.peer, error)};
  }
  return {anonymous: false, peer: peerUser(userId)};
}

export function sendPaidReactionToMessage(world, userId, peer, msgId, count, privacy, error) {
  const message = world.message(userId, peer, msgId);
  const updateStarsBalance = chargeStars(world, userId, count, error);
  const {paidMessages} = reactionsOf(world);
  let paid = paidMessages.get(message.uid);
  if(!paid) {
    paid = new Map();
    paidMessages.set(message.uid, paid);
  }
  const resolved = resolvePaidPrivacy(world, userId, privacy, error);
  const existing = paid.get(userId);
  paid.set(userId, {
    count: (existing?.count ?? 0) + count,
    anonymous: resolved.anonymous,
    peer: resolved.peer
  });

  const recipients = world.isChannel(peer) ?
    [...world.chats.get(peer.channel_id).members] :
    world.recipients(userId, peer).map(([id]) => id);
  const updateFor = (viewerId) => ({
    _: 'updateMessageReactions',
    peer: peer._ === 'peerUser' ? (viewerId === userId ? peer : peerUser(userId)) : peer,
    msg_id: message.id,
    reactions: reactionsView(world, viewerId, message, {empty: true})
  });
  for(const viewerId of recipients) {
    if(viewerId !== userId) {
      world.publish(viewerId, updateFor(viewerId));
    }
  }
  return {updateMessageReactions: updateFor(userId), updateStarsBalance};
}

export function togglePaidReactionPrivacyOnMessage(world, userId, peer, msgId, privacy, error) {
  const message = world.message(userId, peer, msgId);
  if(!message) return false;
  reactionsOf(world).paidPrivacy.set(userId, privacy);
  const paid = reactionsOf(world).paidMessages.get(message.uid);
  const entry = paid?.get(userId);
  if(entry) {
    const resolved = resolvePaidPrivacy(world, userId, privacy, error);
    entry.anonymous = resolved.anonymous;
    entry.peer = resolved.peer;
  }
  return true;
}

export function removeParticipantReactions(world, userId, peer, message, participantId) {
  const {messages} = reactionsOf(world);
  const entries = messages.get(message.uid);
  if(!entries?.some((entry) => entry.userId === participantId)) return;
  messages.set(message.uid, entries.filter((entry) => entry.userId !== participantId));
  return publishReactions(world, userId, peer, message);
}

export {peerKey};
