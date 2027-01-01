import {peerKey} from '../world/entities';

/** A `messages.getHistory` window of a newest-first list, with Telegram's offset rules. */
export function window(messages, {offset_id, offset_date, add_offset = 0, limit, max_id, min_id}) {
  let start = 0;
  if(offset_id || offset_date) {
    start = messages.findIndex((message) => offset_id ? message.id < offset_id : message.date < offset_date);
    start = start === -1 ? messages.length : start;
  }

  start += add_offset;
  return messages
  .slice(Math.max(0, start), Math.max(0, start + limit))
  .filter((message) => (!max_id || message.id < max_id) && (!min_id || message.id > min_id));
}

/** The `messages.Messages` constructor matching the peer and whether the page is complete. */
export function messagesResult({world, me}, peer, page, count) {
  const messages = page.map((message) => world.messageView(me, message));
  const body = {messages, topics: [], ...world.peersIn(me, peer, messages)};
  if(peer && world.isChannel(peer)) {
    return {_: 'messages.channelMessages', pFlags: {}, pts: world.chats.get(peer.channel_id).pts, count, ...body};
  }

  return count === messages.length ? {_: 'messages.messages', ...body} : {_: 'messages.messagesSlice', pFlags: {}, count, ...body};
}

export function dialogsPage({world, me}, peers) {
  const dialogs = peers.map((peer) => world.dialogView(me, peer));
  const messages = peers.map((peer) => world.history(me, peer)[0]).filter(Boolean).map((message) => world.messageView(me, message));
  return {dialogs, messages, ...world.peersIn(me, peers, messages)};
}

/** Pinned dialogs first (in `pinnedOrders` order), then by the date of the last message or draft. */
export function orderedDialogPeers(world, me, folderId) {
  const indexDate = (peer) => {
    const msgDate = world.history(me, peer)[0]?.date ?? 0;
    const draftDate = world.dialogState(me, peer).draft?.date ?? 0;
    const chat = peer._ === 'peerChannel' ? world.chats.get(peer.channel_id) : undefined;
    const communityDate = chat?.kind === 'community' ? chat.date ?? 0 : 0;
    return Math.max(msgDate, draftDate, communityDate);
  };
  const pinnedOrder = world.account(me).pinnedOrders.get(folderId) ?? [];
  const pinRank = (peer) => {
    const idx = pinnedOrder.indexOf(peerKey(peer));
    return idx === -1 ? pinnedOrder.length : idx;
  };
  return world.dialogPeers(me)
  .filter((peer) => world.dialogState(me, peer).folderId === folderId)
  .sort((a, b) => {
    const pinDiff = world.dialogState(me, b).pinned - world.dialogState(me, a).pinned;
    if(pinDiff) return pinDiff;
    if(world.dialogState(me, a).pinned) return pinRank(a) - pinRank(b);
    return indexDate(b) - indexDate(a);
  });
}

export const samePeer = (a, b) => peerKey(a) === peerKey(b);
