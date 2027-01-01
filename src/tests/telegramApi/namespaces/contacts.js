import {peerUser} from '../world/entities';
import {settingsState} from '../world/settings';
import {topPeersOf} from '../world/shell';

export default {
  'contacts.importContactToken'({token}, {world, me}) {
    for(const id of world.users.keys()) {
      const link = settingsState(world, id).contactToken;
      if(link?.expires > world.now && link.url.endsWith('/' + token)) return world.userView(me, id);
    }
    throw new Error('Unknown contact link');
  },

  'contacts.getStatuses'(params, {world, me}) {
    return [...world.users.get(me).contacts].map((user_id) => ({
      _: 'contactStatus', user_id, status: world.userView(me, user_id).status
    }));
  },

  'contacts.getContactIDs'(params, {world, me}) {
    const viewer = world.users.get(me);
    return [...viewer.contacts, ...(viewer.savedContacts ?? []).map(() => 0)];
  },

  'contacts.resetSaved'(params, {world, me}) {
    world.users.get(me).savedContacts = [];
    return true;
  },

  'contacts.deleteByPhones'({phones}, {world, me}) {
    const viewer = world.users.get(me);
    for(const id of viewer.contacts) {
      if(!phones.includes(world.userView(me, id).phone)) continue;
      viewer.contacts.delete(id);
      viewer.contactInfo.delete(id);
      viewer.closeFriends.delete(id);
    }
    return true;
  },

  'contacts.toggleTopPeers'({enabled}, {world, me}) {
    world.users.get(me).suggestionsDisabled = !enabled;
    if(!enabled) topPeersOf(world, me).length = 0;
    return true;
  },

  'contacts.resetTopPeerRating'({peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const peers = topPeersOf(world, me);
    const index = peers.findIndex((item) => item.user_id === target.user_id);
    if(index !== -1) peers.splice(index, 1);
    return true;
  },

  'contacts.getTopPeers'({pFlags}, {world, me}) {
    if(world.users.get(me).suggestionsDisabled) return {_: 'contacts.topPeersDisabled'};
    const peers = pFlags?.correspondents ? topPeersOf(world, me) : [];
    if(!peers.length) {
      return {_: 'contacts.topPeers', categories: [], chats: [], users: []};
    }
    return {
      _: 'contacts.topPeers',
      categories: [{
        _: 'topPeerCategoryPeers',
        category: {_: 'topPeerCategoryCorrespondents'},
        count: peers.length,
        peers: peers.map((peer, i) => ({_: 'topPeer', peer, rating: 100 - i}))
      }],
      ...world.peersIn(me, peers)
    };
  },

  'contacts.getSponsoredPeers'() {
    return {_: 'contacts.sponsoredPeersEmpty'};
  },

  'contacts.getBirthdays'(params, {world, me}) {
    const contacts = settingsState(world, me).contactBirthdays;
    return {
      _: 'contacts.contactBirthdays',
      contacts,
      users: contacts.map((item) => world.userView(me, item.contact_id))
    };
  },

  'contacts.search'({q = '', limit = 50, pFlags}, {world, me}) {
    const query = q.trim().toLowerCase().replace(/^@/, '');
    const matches = (text) => !query || (text || '').toLowerCase().includes(query);
    const viewer = world.users.get(me);
    const myResults = [];
    const results = [];
    if(!pFlags?.broadcasts) {
      for(const user of world.users.values()) {
        if(user.id === me) continue;
        if(pFlags?.bots && !user.bot) continue;
        const name = `${user.firstName || ''} ${user.lastName || ''}`;
        if(!matches(name) && !matches(user.username)) continue;
        const peer = {_: 'peerUser', user_id: user.id};
        if(viewer.contacts.has(user.id)) myResults.push(peer);
        else if(user.username) results.push(peer);
      }
    }
    if(!pFlags?.bots) {
      for(const chat of world.chats.values()) {
        if(pFlags?.broadcasts && chat.kind !== 'channel') continue;
        if(!matches(chat.title) && !matches(chat.username)) continue;
        if(chat.members.has(me)) myResults.push(chat.peer);
        else if(chat.username) results.push(chat.peer);
      }
    }
    const cappedMy = myResults.slice(0, limit);
    const cappedOther = results.slice(0, Math.max(0, limit - cappedMy.length));
    return {
      _: 'contacts.found',
      my_results: cappedMy,
      results: cappedOther,
      ...world.peersIn(me, cappedMy, cappedOther)
    };
  },

  'contacts.getContacts'(params, {world, me}) {
    const contacts = [...world.users.get(me).contacts];
    return {
      _: 'contacts.contacts',
      contacts: contacts.map((user_id) => ({_: 'contact', user_id, mutual: world.users.get(user_id).contacts.has(me)})),
      saved_count: contacts.length,
      users: contacts.map((id) => world.userView(me, id))
    };
  },

  'contacts.updateContactNote'({id, note}, {world, me, error}) {
    const userId = world.peerFromInput(me, id, error).user_id;
    const viewer = world.users.get(me);
    const existing = viewer.contactInfo.get(userId) || {};
    if(note?.text) {
      viewer.contactInfo.set(userId, {...existing, note});
    } else {
      delete existing.note;
      viewer.contactInfo.set(userId, existing);
    }
    return true;
  },

  'contacts.resolvePhone'({phone}, {world, me, error}) {
    const clean = String(phone || '').replace(/\D/g, '');
    if(!clean) {
      throw error('PHONE_NUMBER_INVALID');
    }
    const user = world.userByPhone(clean);
    if(!user) {
      throw error('PHONE_NOT_OCCUPIED');
    }
    return {
      _: 'contacts.resolvedPeer',
      peer: peerUser(user.id),
      chats: [],
      users: [world.userView(me, user.id)]
    };
  },

  'contacts.resolveUsername'({username}, {world, me, error}) {
    const clean = (username || '').replace(/^@/, '');
    const cleanLower = clean.toLowerCase();
    const user = [...world.users.values()].find((candidate) => candidate.username?.toLowerCase() === cleanLower ||
      candidate.usernames?.some((u) => u.pFlags?.active && u.username.toLowerCase() === cleanLower));
    if(user) {
      return {
        _: 'contacts.resolvedPeer',
        peer: {_: 'peerUser', user_id: user.id},
        chats: [],
        users: [world.userView(me, user.id)]
      };
    }
    const chat = [...world.chats.values()].find((candidate) => candidate.username?.toLowerCase() === cleanLower);
    if(chat) {
      return {
        _: 'contacts.resolvedPeer',
        peer: chat.peer,
        chats: [world.chatView(me, chat.id)],
        users: []
      };
    }
    if(!/^[a-zA-Z][\w]{4,31}$/.test(clean)) {
      throw error('USERNAME_INVALID');
    }
    throw error('USERNAME_NOT_OCCUPIED');
  }
};
