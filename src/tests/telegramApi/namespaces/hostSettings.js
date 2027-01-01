function sessionDevices(world, session) {
  world.devices ??= new Map();
  let devices = world.devices.get(session.authKey);
  if(!devices) {
    devices = new Map();
    world.devices.set(session.authKey, devices);
  }
  return devices;
}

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

  'account.registerDevice'({pFlags, token_type, token, app_sandbox, secret, other_uids = []}, {world, me, session}) {
    sessionDevices(world, session).set(`${token_type}:${token}`, {
      userId: me,
      tokenType: token_type,
      token,
      noMuted: !!pFlags?.no_muted,
      appSandbox: !!app_sandbox,
      secret,
      otherUids: other_uids.map(Number)
    });
    return true;
  },

  'account.unregisterDevice'({token_type, token}, {world, session}) {
    sessionDevices(world, session).delete(`${token_type}:${token}`);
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

  'messages.requestWebView'({bot, peer, url}, {world, me, error}) {
    if(peer && peer._ !== 'inputPeerEmpty') {
      world.peerFromInput(me, peer, error);
    }
    const botId = world.peerFromInput(me, bot, error).user_id;
    const botUser = world.users.get(botId);
    if(!botUser?.bot) {
      throw error('BOT_INVALID');
    }
    const resolvedUrl = url || botUser.botMenuButton?.url;
    if(!resolvedUrl) {
      throw error('BOT_WEBVIEW_DISABLED');
    }
    return {
      _: 'webViewResultUrl',
      pFlags: {},
      query_id: '1',
      url: resolvedUrl
    };
  }
};
