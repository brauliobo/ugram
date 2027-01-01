import {peerKey} from '../world/entities';
import {canAdminister} from '../world/groups';
import {paymentsWorld} from '../world/payments';
import {messagesResult, window} from './pages';
import {
  monoforumDialogsList,
  monoforumMessagesForPeer,
  monoforumThreadReadState,
  pinnedSavedOrder,
  reorderSavedDialogPins,
  savedDialogsList,
  savedMessagesForPeer,
  setSavedDialogPinned
} from '../world/saved';

const MAX_PINNED_SAVED = 5;

function monoforumOf({world, me, error}, input) {
  const peer = world.peerFromInput(me, input, error);
  const chat = world.isChannel(peer) && world.chats.get(peer.channel_id);
  if(chat?.kind !== 'monoforum') {
    throw error('PEER_ID_INVALID');
  }
  return {peer, chat};
}

function savedDialogsResponse({world, me}, entries, mono, count = entries.length) {
  const dialogs  = entries.map(({dialog}) => dialog);
  const messages = entries.map(({topMessage}) => world.messageView(me, topMessage));
  const peers    = world.peersIn(me, mono ? [mono.peer] : [], dialogs, messages);
  return dialogs.length === count ?
    {_: 'messages.savedDialogs', dialogs, messages, ...peers} :
    {_: 'messages.savedDialogsSlice', count, dialogs, messages, ...peers};
}

function savedDialogs(context, parent) {
  const {world, me} = context;
  const mono = parent && parent._ !== 'inputPeerEmpty' ? monoforumOf(context, parent).chat : undefined;
  const entries = mono ? monoforumDialogsList(world, me, mono) : savedDialogsList(world, me);
  return {mono, entries};
}

function afterOffset({world, me, error}, entries, {offset_date, offset_id, offset_peer}) {
  if(offset_peer._ !== 'inputPeerEmpty') {
    const key = peerKey(world.peerFromInput(me, offset_peer, error));
    const index = entries.findIndex(({dialog, topMessage}) => peerKey(dialog.peer) === key &&
      (!offset_id || topMessage.id === offset_id) && (!offset_date || topMessage.date === offset_date));
    if(index !== -1) return entries.slice(index + 1);
  }
  if(!offset_date && !offset_id) return entries;
  return entries.filter(({dialog, topMessage}) => {
    if(dialog.pFlags.pinned) return false;
    if(offset_date && topMessage.date !== offset_date) return topMessage.date < offset_date;
    return topMessage.id < offset_id;
  });
}

export default {
  'messages.getSavedDialogs'(params, context) {
    const {mono, entries} = savedDialogs(context, params.parent_peer);
    const list = params.pFlags?.exclude_pinned ? entries.filter(({dialog}) => !dialog.pFlags.pinned) : entries;
    const page = afterOffset(context, list, params).slice(0, params.limit);
    return savedDialogsResponse(context, page, mono, list.length);
  },

  'messages.getSavedDialogsByID'({parent_peer, ids}, context) {
    const {world, me, error} = context;
    if(!ids.length) throw error('SAVED_ID_EMPTY');
    const keys = new Set(ids.map((input) => peerKey(world.peerFromInput(me, input, error))));
    const {mono, entries} = savedDialogs(context, parent_peer);
    return savedDialogsResponse(context, entries.filter(({dialog}) => keys.has(peerKey(dialog.peer))), mono);
  },

  'messages.getPinnedSavedDialogs'(params, context) {
    const entries = savedDialogsList(context.world, context.me).filter(({dialog}) => dialog.pFlags.pinned);
    return savedDialogsResponse(context, entries);
  },

  'messages.toggleSavedDialogPin'({pFlags, peer}, {world, me, error}) {
    if(peer?._ !== 'inputDialogPeer') {
      throw error('PEER_ID_INVALID');
    }
    const target = world.peerFromInput(me, peer.peer, error);
    const order = pinnedSavedOrder(world, me);
    const pinned = !!pFlags?.pinned;
    if(pinned && !order.includes(peerKey(target)) && order.length >= MAX_PINNED_SAVED) {
      throw error('PINNED_DIALOGS_TOO_MUCH');
    }
    setSavedDialogPinned(world, me, target, pinned);
    return true;
  },

  'messages.reorderPinnedSavedDialogs'({order = []}, {world, me, error}) {
    const peers = order.map((input) => {
      if(input?._ !== 'inputDialogPeer') {
        throw error('PEER_ID_INVALID');
      }
      return world.peerFromInput(me, input.peer, error);
    });
    reorderSavedDialogPins(world, me, peers);
    return true;
  },

  'messages.getSavedHistory'({parent_peer, peer, ...page}, context) {
    const {world, me, error} = context;
    if(!peer || peer._ === 'inputPeerEmpty') {
      throw error('SAVED_ID_EMPTY');
    }
    const target = world.peerFromInput(me, peer, error);
    if(parent_peer && parent_peer._ !== 'inputPeerEmpty') {
      const {peer: monoPeer, chat: mono} = monoforumOf(context, parent_peer);
      const history = monoforumMessagesForPeer(world, mono, target);
      return messagesResult(context, monoPeer, window(history, page), history.length);
    }
    const history = savedMessagesForPeer(world, me, target);
    const messages = window(history, page).map((m) => world.messageView(me, m));
    return {_: 'messages.messages', messages, topics: [], ...world.peersIn(me, target, messages)};
  },

  'messages.readSavedHistory'({parent_peer, peer, max_id}, context) {
    const {world, me, error} = context;
    if(!peer || peer._ === 'inputPeerEmpty') {
      throw error('SAVED_ID_EMPTY');
    }
    const target = world.peerFromInput(me, peer, error);
    const {chat: mono} = monoforumOf(context, parent_peer);
    const state = monoforumThreadReadState(mono, me, target);
    state.readInbox = Math.max(state.readInbox, max_id);
    state.unreadMark = false;
    world.publish(me, {
      _: 'updateReadMonoForumInbox',
      channel_id: mono.id,
      saved_peer_id: target,
      read_max_id: state.readInbox
    });
    return true;
  },

  'messages.toggleSuggestedPostApproval'({peer, msg_id, pFlags, schedule_date, reject_comment}, context) {
    const {server, world, me, error} = context;
    const {peer: monoPeer, chat: mono} = monoforumOf(context, peer);
    if(!canAdminister(mono, me, 'manage_direct_messages')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const msg = mono.messages.find((m) => m.id === msg_id);
    if(!msg || !msg.suggestedPost) {
      throw error('MSG_ID_INVALID');
    }
    const rejected = !!pFlags?.reject;
    const resolvedSchedule = rejected ? undefined : (schedule_date || msg.suggestedPost.schedule_date || world.now);
    if(!rejected && msg.suggestedPost.price?._ === 'starsAmount' && BigInt(msg.suggestedPost.price.amount || 0) > 0n) {
      const proposerId = msg.fromId;
      const ledger = paymentsWorld(world).ledger(proposerId);
      if(ledger.starsBalance < BigInt(msg.suggestedPost.price.amount)) {
        throw error('BALANCE_TOO_LOW');
      }
      ledger.starsBalance -= BigInt(msg.suggestedPost.price.amount);
    }
    msg.suggestedPost = {
      ...msg.suggestedPost,
      pFlags: rejected ? {rejected: true} : {accepted: true},
      ...(resolvedSchedule && {schedule_date: resolvedSchedule})
    };
    const action = {
      _: 'messageActionSuggestedPostApproval',
      pFlags: {...(rejected && {rejected: true})},
      ...(reject_comment && {reject_comment}),
      ...(resolvedSchedule && {schedule_date: resolvedSchedule}),
      ...(msg.suggestedPost.price && {price: msg.suggestedPost.price})
    };
    const editUpdate = {_: 'updateEditChannelMessage', message: msg, pts: ++mono.pts, pts_count: 1};
    world.publishToChannel(mono, editUpdate);
    const service = world.send(me, monoPeer, {
      action,
      replyTo: msg.id,
      savedPeerId: msg.savedPeerId
    });
    return server.updates(me, [editUpdate, {_: 'updateNewChannelMessage', message: service.message, pts: service.pts, pts_count: 1}]);
  }
};
