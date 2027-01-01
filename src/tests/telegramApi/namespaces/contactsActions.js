import {peerKey, peerUser} from '../world/entities';
import {getBlockedEntries, getPeerSettings, setPeerBlocked, setPeerSettings} from '../world/contacts';

function userIdOf({world, me, error}, input) {
  return world.peerFromInput(me, input, error).user_id;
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

  'contacts.search'({q = '', limit = 20}, {world, me}) {
    const term = q.trim().toLowerCase().replace(/^@/, '');
    const viewer = world.users.get(me);
    const my_results = [];
    const results = [];
    for(const user of world.users.values()) {
      if(user.id === me) continue;
      const haystack = `${user.firstName || ''} ${user.lastName || ''} ${user.username || ''}`.toLowerCase();
      if(!term || haystack.includes(term)) {
        const peer = peerUser(user.id);
        if(viewer.contacts.has(user.id)) my_results.push(peer);
        else results.push(peer);
      }
    }
    for(const chat of world.chats.values()) {
      const haystack = `${chat.title || ''} ${chat.username || ''}`.toLowerCase();
      if(!term || haystack.includes(term)) {
        if(chat.members.has(me)) my_results.push(chat.peer);
        else results.push(chat.peer);
      }
    }
    const slicedMy = my_results.slice(0, limit);
    const slicedRest = results.slice(0, limit);
    return {
      _: 'contacts.found',
      my_results: slicedMy,
      results: slicedRest,
      ...world.peersIn(me, slicedMy, slicedRest)
    };
  },

  'messages.hidePeerSettingsBar'({peer}, context) {
    const {world, me, error} = context;
    const target = world.peerFromInput(me, peer, error);
    setPeerSettings(world, me, peerKey(target), {});
    return true;
  },

  'messages.getSponsoredMessages'() {
    return {_: 'messages.sponsoredMessagesEmpty'};
  },

  'messages.getMessagesViews'({peer, id, increment}, context) {
    const {world, me, error} = context;
    const target = world.peerFromInput(me, peer, error);
    const views = id.map((msgId) => {
      const msg = world.message(me, target, msgId);
      const count = msg ? (msg.views ?? 1) + (increment ? 1 : 0) : 0;
      if(msg && increment) msg.views = count;
      return {_: 'messageViews', pFlags: {}, views: count, forwards: 0};
    });
    return {
      _: 'messages.messageViews',
      views,
      chats: [],
      users: []
    };
  },

  'stories.getPeerStories'({peer}, context) {
    const {world, me, error} = context;
    const target = world.peerFromInput(me, peer, error);
    return {
      _: 'stories.peerStories',
      stories: {_: 'peerStories', pFlags: {}, peer: target, stories: []},
      ...world.peersIn(me, target)
    };
  },

  'account.getPrivacy'() {
    return {
      _: 'account.privacyRules',
      rules: [{_: 'privacyValueAllowAll'}],
      chats: [],
      users: []
    };
  }
};
