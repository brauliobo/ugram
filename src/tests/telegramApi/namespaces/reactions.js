/** This server offers no reactions: every list of them is empty. */
const none = () => ({_: 'messages.reactions', hash: 0, reactions: []});

export default {
  'messages.getAvailableReactions'() {
    return {_: 'messages.availableReactions', hash: 0, reactions: []};
  },

  'messages.getTopReactions': none,
  'messages.getRecentReactions': none,
  'messages.getDefaultTagReactions': none,

  'messages.getPaidReactionPrivacy'(params, {world}) {
    const update = {_: 'updatePaidReactionPrivacy', private: {_: 'paidReactionPrivacyDefault'}};
    return {_: 'updates', updates: [update], users: [], chats: [], date: world.now, seq: 0};
  }
};
