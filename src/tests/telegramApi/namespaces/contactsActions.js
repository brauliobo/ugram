import {peerKey, peerUser} from '../world/entities';
import {findByUsername, getBlockedEntries, getPeerSettings, setPeerBlocked, setPeerSettings} from '../world/contacts';
import {userIdOf} from './messagesGroups';


function activeUsernamesPayload(user) {
  if(user.usernames?.length) {
    return user.usernames;
  }
  return user.username ? [{_: 'username', pFlags: {editable: true, active: true}, username: user.username}] : [];
}

function isValidUsernameFormat(username) {
  return typeof username === 'string' && /^[a-zA-Z0-9_]{4,32}$/.test(username) && /^[a-zA-Z]/.test(username) && !username.endsWith('_') && !username.includes('__');
}

export default {
  'account.reportPeer'({peer, reason, message}, {world, me, error}) {
    const viewer = world.users.get(me);
    viewer.reports ??= [];
    viewer.reports.push({target: world.peerFromInput(me, peer, error), reason, message});
    return true;
  },

  'account.reportProfilePhoto'({peer, photo_id, reason, message}, {world, me, error}) {
    const viewer = world.users.get(me);
    viewer.reports ??= [];
    viewer.reports.push({target: world.peerFromInput(me, peer, error), photo_id, reason, message});
    return true;
  },

  'contacts.blockFromReplies'({msg_id, pFlags}, {world, me}) {
    const replies = peerUser(1271266957);
    const sender = world.message(me, replies, msg_id).fwdFrom.from_id;
    setPeerBlocked(world, me, peerKey(sender), true);
    if(pFlags?.report_spam) {
      const viewer = world.users.get(me);
      viewer.reports ??= [];
      viewer.reports.push({target: sender, msg_id});
    }
    const ids = world.history(me, replies).filter((item) =>
      pFlags?.delete_history && item.fwdFrom?.from_id?.user_id === sender.user_id ||
      pFlags?.delete_message && item.id === msg_id).map((item) => item.id);
    world.delete(me, ids, false);
    return {
      _: 'updates', date: world.now, seq: 0, users: [world.userView(me, sender.user_id)], chats: [],
      updates: [{_: 'updatePeerBlocked', peer_id: sender, pFlags: {blocked: true}}]
    };
  },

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

  'contacts.acceptContact'({id}, context) {
    const {world, me} = context;
    const userId = userIdOf(context, id);
    const viewer = world.users.get(me);
    viewer.phonePrivacyExceptions ??= new Set();
    viewer.phonePrivacyExceptions.add(userId);
    const peer = peerUser(userId);
    const settings = setPeerSettings(world, me, peerKey(peer), {});
    return {_: 'updates', updates: [{_: 'updatePeerSettings', peer, settings}], users: [], chats: [], date: world.now, seq: 0};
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
    viewer.contactInfo.set(userId, {
      firstName: params.first_name,
      lastName: params.last_name !== undefined ? params.last_name : target.lastName,
      phone: params.phone || target.phone,
      ...(params.note && {note: params.note})
    });
    if(params.pFlags?.add_phone_privacy_exception) {
      viewer.phonePrivacyExceptions ??= new Set();
      viewer.phonePrivacyExceptions.add(userId);
    }
    const key = peerKey(peerUser(userId));
    const currentSettings = getPeerSettings(world, me, key);
    if(currentSettings.pFlags?.add_contact) {
      const nextFlags = {...currentSettings.pFlags};
      delete nextFlags.add_contact;
      const {_: _type, pFlags: _flags, ...extra} = currentSettings;
      setPeerSettings(world, me, key, nextFlags, extra);
    }
    return {
      _: 'updates',
      updates: [{
        _: 'updatePeerSettings',
        peer: peerUser(userId),
        settings: getPeerSettings(world, me, key)
      }],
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
      viewer.contactInfo.delete(userId);
      viewer.closeFriends.delete(userId);
    }
    return {
      _: 'updates',
      updates: userIds.map((userId) => ({
        _: 'updatePeerSettings',
        peer: peerUser(userId),
        settings: getPeerSettings(world, me, peerKey(peerUser(userId)))
      })),
      users: userIds.map((userId) => world.userView(me, userId)),
      chats: [],
      date: world.now,
      seq: 0
    };
  },

  'contacts.editCloseFriends'({id}, {world, me}) {
    const viewer = world.users.get(me);
    viewer.closeFriends = new Set(id.filter((userId) => viewer.contacts.has(userId)));
    return true;
  },

  'contacts.setBlocked'({id, limit, pFlags}, {world, me, error}) {
    const stories = !!pFlags?.my_stories_from;
    const entries = getBlockedEntries(world, me).filter(([, state]) => state.myStoriesFrom === stories);
    const peers = id.map((input) => world.peerFromInput(me, input, error));
    for(const [key] of entries.slice(0, limit)) setPeerBlocked(world, me, key, false, stories);
    for(const peer of peers) setPeerBlocked(world, me, peerKey(peer), true, stories);
    return true;
  },

  'contacts.getBlocked'({pFlags, offset = 0, limit = 20}, {world, me}) {
    const entries = getBlockedEntries(world, me)
      .filter(([, state]) => !!pFlags?.my_stories_from ? state.myStoriesFrom : !state.myStoriesFrom);
    const slice = entries.slice(offset, limit ? offset + limit : undefined);
    const peers = slice.map(([key]) => {
      const [type, rawId] = key.split(':');
      const numId = Number(rawId);
      return type === 'peerUser' ? {_: 'peerUser', user_id: numId} : {_: type, [type === 'peerChat' ? 'chat_id' : 'channel_id']: numId};
    });
    const blocked = peers.map((peer_id) => ({_: 'peerBlocked', peer_id, date: world.now}));
    if(offset === 0 && (!limit || entries.length <= limit)) {
      return {
        _: 'contacts.blocked',
        blocked,
        ...world.peersIn(me, peers)
      };
    }
    return {
      _: 'contacts.blockedSlice',
      count: entries.length,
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
    const user = world.users.get(me);
    user.username = clean || undefined;
    if(user.usernames?.length) {
      const idx = user.usernames.findIndex((item) => item.pFlags?.editable);
      if(clean) {
        const entry = {_: 'username', pFlags: {editable: true, active: true}, username: clean};
        if(idx >= 0) user.usernames[idx] = entry;
        else user.usernames.unshift(entry);
      } else if(idx >= 0) {
        user.usernames.splice(idx, 1);
      }
    }
    world.publish(me, {
      _: 'updateUserName',
      user_id: me,
      first_name: user.firstName,
      last_name: user.lastName || '',
      usernames: activeUsernamesPayload(user)
    });
    return world.userView(me, me);
  },

  'account.updateProfile'({first_name, last_name, about}, {world, me, error}) {
    const user = world.users.get(me);
    if(first_name !== undefined) {
      if(!first_name.trim()) {
        throw error('FIRSTNAME_INVALID');
      }
      user.firstName = first_name;
    }
    if(last_name !== undefined) {
      user.lastName = last_name || undefined;
    }
    if(about !== undefined) {
      const limit = user.premium ? 140 : 70;
      if(about.length > limit) {
        throw error('ABOUT_TOO_LONG');
      }
      user.about = about;
    }
    world.publish(me, {
      _: 'updateUserName',
      user_id: me,
      first_name: user.firstName,
      last_name: user.lastName || '',
      usernames: activeUsernamesPayload(user)
    });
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
