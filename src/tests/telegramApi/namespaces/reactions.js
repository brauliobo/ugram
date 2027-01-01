import {peerUser} from '../world/entities';
import {canAdminister} from '../world/groups';
import {
  clearUnreadReactions,
  removeParticipantReactions,
  hasUnreadReaction,
  isReactionAllowed,
  reactToMessage,
  reactionListEntries,
  reactionsOf,
  reactionsView,
  sameReaction,
  sendPaidReactionToMessage,
  togglePaidReactionPrivacyOnMessage
} from '../world/reactions';
import {messagesResult, window} from './pages';

function chatForPeer(world, peer) {
  if(peer._ === 'peerChat') return world.chats.get(peer.chat_id);
  if(peer._ === 'peerChannel') return world.chats.get(peer.channel_id);
  return undefined;
}

function moderationTarget(peer, participant, world, me, error) {
  const target = world.peerFromInput(me, peer, error);
  const chat = chatForPeer(world, target);
  if(!chat || !canAdminister(chat, me, 'delete_messages')) {
    throw error('PEER_ID_INVALID');
  }
  const participantPeer = world.peerFromInput(me, participant, error);
  const participantId = participantPeer.user_id ?? participantPeer.channel_id;
  return {target, participantId};
}

export default {
  'messages.getAvailableReactions'(params, {world}) {
    return {_: 'messages.availableReactions', hash: 0, reactions: reactionsOf(world).available};
  },

  'messages.getTopReactions'({limit}, {world}) {
    return {_: 'messages.reactions', hash: 0, reactions: reactionsOf(world).top.slice(0, limit)};
  },

  'messages.getRecentReactions'({limit}, {world}) {
    return {_: 'messages.reactions', hash: 0, reactions: reactionsOf(world).recent.slice(0, limit)};
  },

  'messages.getDefaultTagReactions'(params, {world}) {
    return {_: 'messages.reactions', hash: 0, reactions: reactionsOf(world).top.slice()};
  },

  'messages.getMessagesReactions'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const known = new Set(world.history(me, target).map((message) => message.id));
    const updates = id.filter((msgId) => known.has(msgId)).map((msgId) => {
      const message = world.message(me, target, msgId);
      return {
        _: 'updateMessageReactions',
        peer: target,
        msg_id: msgId,
        reactions: reactionsView(world, me, message, {empty: true})
      };
    });
    return {_: 'updates', updates, users: [], chats: [], date: world.now, seq: 0};
  },

  'messages.sendReaction'({peer, msg_id, reaction = [], pFlags}, {world, me, server, error}) {
    const target = world.peerFromInput(me, peer, error);
    const message = world.message(me, target, msg_id);
    if(!message) throw error('MESSAGE_ID_INVALID');

    const chat = chatForPeer(world, target);
    const limit = chat?.reactionsLimit ?? 3;
    if(reaction.length > limit) {
      throw error('REACTIONS_TOO_MANY');
    }
    for(const item of reaction) {
      if(!isReactionAllowed(world, chat, item)) {
        throw error('REACTION_INVALID');
      }
    }

    if(pFlags?.add_to_recent && reaction.length) {
      const {recent} = reactionsOf(world);
      for(const item of reaction) {
        const idx = recent.findIndex((existing) => sameReaction(existing, item));
        if(idx !== -1) recent.splice(idx, 1);
        recent.unshift(item);
      }
    }

    const update = reactToMessage(world, me, target, msg_id, reaction);
    return server.updates(me, [update]);
  },

  'messages.getMessageReactionsList'({peer, id, reaction, offset, limit}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const message = world.message(me, target, id);
    if(!message) throw error('MESSAGE_ID_INVALID');

    const all = reactionListEntries(world, message, reaction);
    const start = offset ? Number(offset) : 0;
    const page = all.slice(start, start + limit);
    const nextOffset = start + page.length < all.length ? String(start + page.length) : undefined;
    const rendered = page.map((entry) => ({
      _: 'messagePeerReaction',
      pFlags: {
        ...(entry.userId === me && {my: true}),
        ...(entry.unread && message.fromId === me && entry.userId !== me && {unread: true})
      },
      peer_id: peerUser(entry.userId),
      date: entry.date,
      reaction: entry.reaction
    }));
    return {
      _: 'messages.messageReactionsList',
      count: all.length,
      reactions: rendered,
      ...world.peersIn(me, rendered),
      ...(nextOffset !== undefined && {next_offset: nextOffset})
    };
  },

  'messages.getMessageReadParticipants'({peer, msg_id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const message = world.message(me, target, msg_id);
    if(!message) throw error('MESSAGE_ID_INVALID');
    const chat = chatForPeer(world, target);
    if(!chat) return [];
    if(chat.members.size > 100) throw error('CHAT_TOO_BIG');
    if(world.now - message.date > 604800) throw error('MESSAGE_TOO_OLD');
    const dates = [];
    for(const memberId of chat.members) {
      if(memberId === me) continue;
      const memberMsgId = world.isChannel(target) ?
        msg_id :
        world.account(memberId).messages.find((m) => m.uid === message.uid)?.id;
      if(memberMsgId !== undefined && world.dialogState(memberId, target).readInbox >= memberMsgId) {
        dates.push({_: 'readParticipantDate', user_id: memberId, date: message.date + 1});
      }
    }
    return dates;
  },

  'messages.getUnreadReactions'(params, context) {
    const {world, me, error} = context;
    const target = world.peerFromInput(me, params.peer, error);
    const unread = world.history(me, target).filter((message) => hasUnreadReaction(world, me, message));
    return messagesResult(context, target, window(unread, params), unread.length);
  },

  'messages.getUnreadMentions'(params, context) {
    const {world, me, error} = context;
    const target = world.peerFromInput(me, params.peer, error);
    return messagesResult(context, target, [], 0);
  },

  'messages.readReactions'({peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    clearUnreadReactions(world, me, target);
    return {_: 'messages.affectedHistory', pts: world.account(me).pts, pts_count: 0, offset: 0};
  },

  'messages.readMentions'({peer}, {world, me, error}) {
    world.peerFromInput(me, peer, error);
    return {_: 'messages.affectedHistory', pts: world.account(me).pts, pts_count: 0, offset: 0};
  },

  'messages.setDefaultReaction'({reaction}, {world, error}) {
    const state = reactionsOf(world);
    if(reaction._ === 'reactionEmoji') {
      const known = state.available.find((item) => item.reaction === reaction.emoticon && !item.pFlags.inactive);
      if(!known) throw error('REACTION_INVALID');
    }
    state.defaultReaction = reaction;
    return true;
  },

  'messages.clearRecentReactions'(params, {world}) {
    reactionsOf(world).recent = [];
    return true;
  },

  'messages.getPaidReactionPrivacy'(params, {world, me}) {
    const privacy = reactionsOf(world).paidPrivacy.get(me) ?? {_: 'paidReactionPrivacyDefault'};
    return {
      _: 'updates',
      updates: [{_: 'updatePaidReactionPrivacy', private: privacy}],
      users: [],
      chats: [],
      date: world.now,
      seq: 0
    };
  },

  'messages.togglePaidReactionPrivacy'({peer, msg_id, private: privacy}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const message = world.message(me, target, msg_id);
    if(!message) throw error('MESSAGE_ID_INVALID');
    return togglePaidReactionPrivacyOnMessage(world, me, target, msg_id, privacy, error);
  },

  'messages.sendPaidReaction'({peer, msg_id, count, private: privacy}, {world, me, server, error}) {
    const target = world.peerFromInput(me, peer, error);
    const message = world.message(me, target, msg_id);
    if(!message) throw error('MESSAGE_ID_INVALID');
    const {updateMessageReactions, updateStarsBalance} = sendPaidReactionToMessage(world, me, target, msg_id, count, privacy, error);
    world.publish(me, updateStarsBalance);
    return server.updates(me, [updateMessageReactions]);
  },

  'messages.getAvailableEffects'({hash}, {world}) {
    return hash === world.effects.hash ? {_: 'messages.availableEffectsNotModified'} : world.effects;
  },

  'messages.deleteParticipantReaction'({peer, msg_id, participant}, {world, me, server, error}) {
    const {target, participantId} = moderationTarget(peer, participant, world, me, error);
    const message = world.message(me, target, msg_id);
    if(!message) return server.updates(me, []);
    const update = removeParticipantReactions(world, me, target, message, participantId);
    return server.updates(me, update ? [update] : []);
  },

  'messages.deleteParticipantReactions'({peer, participant}, {world, me, error}) {
    const {target, participantId} = moderationTarget(peer, participant, world, me, error);
    for(const message of world.history(me, target)) {
      removeParticipantReactions(world, me, target, message, participantId);
    }
    return true;
  },

  'messages.reportReaction'({peer, id, reaction_peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const message = world.message(me, target, id);
    if(!message) throw error('MSG_ID_INVALID');
    const participantPeer = world.peerFromInput(me, reaction_peer, error);
    world.reportedReactions ??= [];
    world.reportedReactions.push({by: me, peer: target, msgId: id, reactionPeer: participantPeer});
    return true;
  }
};
