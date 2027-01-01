import {settingsState} from '../world/settings';

const BOT_USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{3,31}$/;

function isUsernameTaken(world, username) {
  const target = String(username || '').toLowerCase();
  for(const user of world.users.values()) {
    if(user.username?.toLowerCase() === target ||
      user.usernames?.some((u) => u.username.toLowerCase() === target)) {
      return true;
    }
  }
  for(const chat of world.chats.values()) {
    if(chat.username?.toLowerCase() === target) {
      return true;
    }
  }
  return false;
}

function getBotUser(world, me, input, error) {
  const peer = world.peerFromInput(me, input, error);
  const user = world.users.get(peer.user_id);
  if(!user?.bot) {
    throw error('USER_BOT_INVALID');
  }
  return user;
}

export default {
  'bots.checkUsername'({username}, {world, error}) {
    if(!BOT_USERNAME_RE.test(String(username || ''))) {
      throw error('USERNAME_INVALID');
    }
    return !isUsernameTaken(world, username);
  },

  'bots.createBot'({name, username}, {world, me, error}) {
    const clean = String(username || '');
    if(!BOT_USERNAME_RE.test(clean) || !clean.toLowerCase().endsWith('bot')) {
      throw error('USERNAME_INVALID');
    }
    if(isUsernameTaken(world, clean)) {
      throw error('USERNAME_OCCUPIED');
    }
    const botUser = world.addUser({
      firstName: name || 'Bot',
      username: clean,
      bot: true
    });
    botUser.botCanEdit = true;
    botUser.ownerId = me;
    botUser.usernames = [{_: 'username', pFlags: {editable: true, active: true}, username: clean}];
    return world.userView(me, botUser.id);
  },

  'messages.sendBotRequestedPeer'({peer, msg_id, button_id, requested_peers}, {world, me, server, error}) {
    const targetPeer = world.peerFromInput(me, peer, error);
    const peers = (requested_peers || []).map((item) => {
      const resolved = world.peerFromInput(me, item, error);
      const user = world.users.get(resolved.user_id);
      return {
        _: 'requestedPeerUser',
        pFlags: {},
        user_id: resolved.user_id,
        first_name: user.firstName || '',
        last_name: user.lastName || '',
        ...(user.username && {username: user.username})
      };
    });
    const sent = world.send(me, targetPeer, {
      action: {_: 'messageActionRequestedPeerSentMe', button_id, peers},
      replyTo: msg_id
    });
    return server.updates(me, [{_: 'updateNewMessage', message: sent.message, pts: sent.pts, pts_count: 1}]);
  },

  'bots.getAdminedBots'(params, {world, me}) {
    return [...world.users.values()]
    .filter((u) => u.bot && u.ownerId === me)
    .map((u) => world.userView(me, u.id));
  },

  'bots.getBotRecommendations'({bot}, {world, me, error}) {
    const botId = world.peerFromInput(me, bot, error).user_id;
    const target = world.users.get(botId);
    if(!target?.bot) {
      throw error('BOT_INVALID');
    }
    const recommendations = target.botRecommendations || [];
    return {
      _: 'users.usersSlice',
      count: recommendations.length,
      users: recommendations.map((user) => world.userView(me, user.id))
    };
  },

  'bots.getBotInfo'({bot}, {world, me, error}) {
    const botUser = bot ? getBotUser(world, me, bot, error) : world.users.get(me);
    const state = settingsState(world, botUser.id);
    return {
      _: 'bots.botInfo',
      name: botUser.firstName || '',
      about: state.about || '',
      description: state.botDescription || ''
    };
  },

  'bots.setBotInfo'({bot, name, about, description}, {world, me, error}) {
    const botUser = bot ? getBotUser(world, me, bot, error) : world.users.get(me);
    const state = settingsState(world, botUser.id);
    if(name !== undefined) {
      botUser.firstName = name;
    }
    if(about !== undefined) {
      state.about = about;
    }
    if(description !== undefined) {
      state.botDescription = description;
    }
    world.publish(me, {_: 'updateUser', user_id: botUser.id});
    return true;
  },

  'bots.toggleUsername'({bot, username, active}, {world, me, error}) {
    const botUser = getBotUser(world, me, bot, error);
    const target = String(username || '').toLowerCase();
    const list = botUser.usernames || (botUser.username ? [{_: 'username', pFlags: {editable: true, active: true}, username: botUser.username}] : []);
    const item = list.find((u) => u.username.toLowerCase() === target);
    if(!item) {
      throw error('USERNAME_INVALID');
    }
    item.pFlags = {...item.pFlags, ...(active ? {active: true} : {})};
    if(!active) {
      delete item.pFlags.active;
    }
    botUser.usernames = list;
    world.publish(me, {
      _: 'updateUserName',
      user_id: botUser.id,
      first_name: botUser.firstName || '',
      last_name: botUser.lastName || '',
      usernames: list
    });
    return true;
  },

  'bots.reorderUsernames'({bot, order}, {world, me, error}) {
    const botUser = getBotUser(world, me, bot, error);
    const list = botUser.usernames || [];
    const byName = new Map(list.map((u) => [u.username.toLowerCase(), u]));
    const activeOrdered = (order || []).map((name) => byName.get(String(name).toLowerCase())).filter(Boolean);
    if(activeOrdered.length !== (order || []).length) {
      throw error('ORDER_INVALID');
    }
    const activeSet = new Set(activeOrdered);
    botUser.usernames = [...activeOrdered, ...list.filter((u) => !activeSet.has(u))];
    return true;
  },

  'bots.exportBotToken'({bot, revoke}, {world, me, error}) {
    const botUser = getBotUser(world, me, bot, error);
    const state = settingsState(world, botUser.id);
    if(revoke || !state.botToken) {
      state.botTokenVersion = (state.botTokenVersion || 0) + 1;
      state.botToken = `${botUser.id}:token_${state.botTokenVersion}`;
    }
    return {_: 'bots.exportedBotToken', token: state.botToken};
  },

  'bots.getAccessSettings'({bot}, {world, me, error}) {
    const botUser = getBotUser(world, me, bot, error);
    const state = settingsState(world, botUser.id);
    return {
      _: 'bots.accessSettings',
      pFlags: state.accessRestricted ? {restricted: true} : {},
      add_users: (state.accessUsers || []).map((id) => world.userView(me, id))
    };
  },

  'bots.editAccessSettings'({bot, pFlags, add_users}, {world, me, error}) {
    const botUser = getBotUser(world, me, bot, error);
    const state = settingsState(world, botUser.id);
    state.accessRestricted = !!pFlags?.restricted;
    if(add_users) {
      state.accessUsers = add_users.map((u) => world.peerFromInput(me, u, error).user_id);
    }
    return true;
  },

  'bots.setCustomVerification'({peer, bot, pFlags, custom_description}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    if(bot) {
      getBotUser(world, me, bot, error);
    }
    const state = settingsState(world, target.user_id || target.channel_id);
    state.customVerification = pFlags?.enabled ? (custom_description || 'Verified') : undefined;
    return true;
  },

  'bots.toggleUserEmojiStatusPermission'({bot, enabled}, {world, me, error}) {
    const botUser = getBotUser(world, me, bot, error);
    botUser.emojiStatusPermission = !!enabled;
    return true;
  }
};
