import {peerKey, peerUser} from '../world/entities';
import {getBlockedEntries, getPeerSettings, setPeerBlocked, setPeerSettings} from '../world/contacts';

function userIdOf({world, me, error}, input) {
  return world.peerFromInput(me, input, error).user_id;
}

function findByUsername(world, username) {
  const normalized = username.replace(/^@/, '').toLowerCase();
  for(const user of world.users.values()) {
    if(user.username?.toLowerCase() === normalized) {
      return {kind: 'user', entity: user};
    }
  }
  for(const chat of world.chats.values()) {
    if(chat.username?.toLowerCase() === normalized) {
      return {kind: 'chat', entity: chat};
    }
  }
  return undefined;
}

function isValidUsernameFormat(username) {
  return typeof username === 'string' && /^[a-zA-Z][\w]{4,31}$/.test(username);
}

export default {
  'contacts.block'(params, context) {
    const {world, me, error} = context;
    const target = world.peerFromInput(me, params.id, error);
    const myStoriesFrom = !!params.pFlags?.my_stories_from;
    setPeerBlocked(world, me, peerKey(target), true, myStoriesFrom);
    world.publish(me, {
      _: 'updatePeerBlocked',
      pFlags: {blocked: true, ...(myStoriesFrom && {blocked_my_stories_from: true})},
      peer_id: target
    });
    return true;
  },

  'contacts.unblock'(params, context) {
    const {world, me, error} = context;
    const target = world.peerFromInput(me, params.id, error);
    setPeerBlocked(world, me, peerKey(target), false);
    world.publish(me, {
      _: 'updatePeerBlocked',
      pFlags: {},
      peer_id: target
    });
    return true;
  },

  'contacts.addContact'(params, context) {
    const {world, me, error} = context;
    const userId = userIdOf(context, params.id);
    if(!params.first_name?.trim()) {
      throw error('CONTACT_NAME_EMPTY');
    }
    const viewer = world.users.get(me);
    viewer.contacts.add(userId);
    const target = world.users.get(userId);
    target.firstName = params.first_name;
    if(params.last_name !== undefined) target.lastName = params.last_name;
    if(params.phone) target.phone = params.phone;
    const key = peerKey(peerUser(userId));
    const currentSettings = getPeerSettings(world, me, key);
    if(currentSettings.pFlags?.add_contact) {
      const nextFlags = {...currentSettings.pFlags};
      delete nextFlags.add_contact;
      setPeerSettings(world, me, key, nextFlags);
    }
    return {
      _: 'updates',
      updates: [],
      users: [world.userView(me, userId)],
      chats: [],
      date: world.now,
      seq: 0
    };
  },

  'contacts.deleteContacts'({id}, context) {
    const {world, me} = context;
    const viewer = world.users.get(me);
    const userIds = id.map((input) => userIdOf(context, input));
    for(const userId of userIds) {
      viewer.contacts.delete(userId);
    }
    return {
      _: 'updates',
      updates: [],
      users: userIds.map((userId) => world.userView(me, userId)),
      chats: [],
      date: world.now,
      seq: 0
    };
  },

  'contacts.getBlocked'({offset = 0, limit = 20}, {world, me}) {
    const entries = getBlockedEntries(world, me);
    const slice = entries.slice(offset, limit ? offset + limit : undefined);
    const peers = slice.map(([key]) => {
      const [type, rawId] = key.split(':');
      const numId = Number(rawId);
      return type === 'peerUser' ? {_: 'peerUser', user_id: numId} : {_: type, [type === 'peerChat' ? 'chat_id' : 'channel_id']: numId};
    });
    const blocked = peers.map((peer_id) => ({_: 'peerBlocked', peer_id, date: world.now}));
    return {
      _: 'contacts.blocked',
      blocked,
      ...world.peersIn(me, peers)
    };
  },

  'messages.hidePeerSettingsBar'({peer}, context) {
    const {world, me, error} = context;
    const target = world.peerFromInput(me, peer, error);
    setPeerSettings(world, me, peerKey(target), {});
    return true;
  },

  'account.getPrivacy'() {
    return {
      _: 'account.privacyRules',
      rules: [{_: 'privacyValueAllowAll'}],
      chats: [],
      users: []
    };
  },

  'account.checkUsername'({username}, {world, error}) {
    if(!isValidUsernameFormat(username)) {
      throw error('USERNAME_INVALID');
    }
    return !findByUsername(world, username);
  },

  'account.updateUsername'({username}, {world, me, error}) {
    const clean = username || '';
    if(clean && !isValidUsernameFormat(clean)) {
      throw error('USERNAME_INVALID');
    }
    if(clean) {
      const existing = findByUsername(world, clean);
      if(existing && !(existing.kind === 'user' && existing.entity.id === me)) {
        throw error('USERNAME_OCCUPIED');
      }
    }
    world.users.get(me).username = clean || undefined;
    return world.userView(me, me);
  },

  'account.updateProfile'({first_name, last_name, about}, {world, me}) {
    const user = world.users.get(me);
    if(first_name !== undefined) user.firstName = first_name;
    if(last_name !== undefined) user.lastName = last_name;
    if(about !== undefined) user.about = about;
    return world.userView(me, me);
  },

  'account.getPaidMessagesRevenue'() {
    return {_: 'account.paidMessagesRevenue', stars_amount: 0};
  },

  'account.toggleNoPaidMessagesException'({user_id: input, pFlags}, context) {
    const {world, me, error} = context;
    const userId = userIdOf(context, input);
    if(!world.users.has(userId)) {
      throw error('USER_ID_INVALID');
    }
    const key = peerKey(peerUser(userId));
    const current = getPeerSettings(world, me, key);
    const nextFlags = {...current.pFlags};
    if(!pFlags?.require_payment) {
      setPeerSettings(world, me, key, nextFlags);
    }
    return true;
  },

  'account.updateEmojiStatus'({emoji_status}, {world, me}) {
    world.users.get(me).emojiStatus = emoji_status;
    return true;
  },

  'channels.exportMessageLink'({channel, id}, {world, me, error}) {
    const target = world.peerFromInput(me, channel, error);
    const chat = world.chats.get(target.channel_id);
    if(!chat) {
      throw error('CHANNEL_INVALID');
    }
    const base = chat.username || `c/${chat.id}`;
    return {
      _: 'exportedMessageLink',
      link: `https://t.me/${base}/${id}`,
      html: `<a href="https://t.me/${base}/${id}">Link</a>`
    };
  }
};
