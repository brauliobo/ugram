/** This server offers no reactions: every list of them is empty. */
const none = () => ({_: 'messages.reactions', hash: 0, reactions: []});

export default {
  'messages.getAvailableReactions'() {
    return {_: 'messages.availableReactions', hash: 0, reactions: []};
  },

  'messages.getTopReactions': none,
  'messages.getRecentReactions': none,
  'messages.getDefaultTagReactions': none,

  'messages.getMessagesReactions'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const known = new Set(world.history(me, target).map((message) => message.id));
    const updates = id.filter((msgId) => known.has(msgId)).map((msgId) => ({
      _: 'updateMessageReactions',
      peer: target,
      msg_id: msgId,
      reactions: {_: 'messageReactions', pFlags: {}, results: []}
    }));
    return {_: 'updates', updates, users: [], chats: [], date: world.now, seq: 0};
  },

  'messages.getPaidReactionPrivacy'(params, {world}) {
    const update = {_: 'updatePaidReactionPrivacy', private: {_: 'paidReactionPrivacyDefault'}};
    return {_: 'updates', updates: [update], users: [], chats: [], date: world.now, seq: 0};
  }
};
