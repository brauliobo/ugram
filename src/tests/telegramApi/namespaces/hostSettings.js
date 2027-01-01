export default {
  'account.getPasskeys'() {
    return {
      _: 'account.passkeys',
      passkeys: []
    };
  },

  'account.getPrivacy'() {
    return {
      _: 'account.privacyRules',
      rules: [{_: 'privacyValueAllowAll'}],
      chats: [],
      users: []
    };
  },

  'account.registerDevice'() {
    return true;
  },

  'account.unregisterDevice'() {
    return true;
  },

  'contacts.getBlocked'() {
    return {
      _: 'contacts.blocked',
      blocked: [],
      chats: [],
      users: []
    };
  },

  'messages.getDefaultHistoryTTL'() {
    return {
      _: 'defaultHistoryTTL',
      period: 0
    };
  }
};
