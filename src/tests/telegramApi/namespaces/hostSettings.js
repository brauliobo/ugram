export default {
  'account.getContactSignUpNotification'() {
    return false;
  },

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

  'account.getReactionsNotifySettings'() {
    return {
      _: 'reactionsNotifySettings',
      pFlags: {},
      sound: {_: 'notificationSoundDefault'},
      show_previews: true
    };
  },

  'account.getSavedRingtones'() {
    return {
      _: 'account.savedRingtones',
      hash: '0',
      ringtones: []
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
  },

  'messages.requestWebView'({bot, url}, {world, me, error}) {
    const botId = world.peerFromInput(me, bot, error).user_id;
    const botUser = world.users.get(botId);
    return {
      _: 'webViewResultUrl',
      pFlags: {},
      query_id: '1',
      url: url || botUser?.botMenuButton?.url || 'https://bot.example/app'
    };
  }
};
