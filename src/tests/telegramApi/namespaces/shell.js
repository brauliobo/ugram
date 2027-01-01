import {peerId, peerKey, peerUser} from '../world/entities';
import {addMembers, chatPhotoView, isChannel, role} from '../world/groups';
import {deepLinkInfoOf, searchPostsFloodOf} from '../world/shell';
import {messagesResult, window} from './pages';
import {channelOf} from './channelsGroups';

const FILTER_PREDICATES = {
  inputMessagesFilterEmpty: () => true,
  inputMessagesFilterPinned: (message) => !!message.pinned,
  inputMessagesFilterPhotos: (message) => message.media?._ === 'messageMediaPhoto',
  inputMessagesFilterPhotoVideo: (message) => message.media?._ === 'messageMediaPhoto' ||
    (message.media?._ === 'messageMediaDocument' && message.media.document?.mime_type?.startsWith('video/')),
  inputMessagesFilterVideo: (message) => message.media?._ === 'messageMediaDocument' &&
    message.media.document?.mime_type?.startsWith('video/'),
  inputMessagesFilterDocument: (message) => message.media?._ === 'messageMediaDocument',
  inputMessagesFilterUrl: (message) => /https?:\/\//.test(message.message),
  inputMessagesFilterMusic: (message) => message.media?._ === 'messageMediaDocument' &&
    message.media.document?.mime_type?.startsWith('audio/'),
  inputMessagesFilterRoundVoice: (message) => message.media?._ === 'messageMediaDocument' &&
    message.media.document?.mime_type?.startsWith('audio/'),
  inputMessagesFilterPhoneCalls: (message) => message.action?._ === 'messageActionPhoneCall'
};

function matchesText(entity, needle) {
  if(!needle) {
    return false;
  }
  const fields = [entity.firstName, entity.lastName, entity.title, entity.username].filter(Boolean);
  return fields.some((field) => field.toLowerCase().includes(needle));
}

function findInvite(world, hash) {
  for(const chat of world.chats.values()) {
    const invite = chat.invites?.find((item) => item.hash === hash);
    if(invite) {
      return {chat, invite};
    }
  }
  return undefined;
}

function matchesSearchFilter(message, filter) {
  const fn = FILTER_PREDICATES[filter?._ || 'inputMessagesFilterEmpty'];
  return !message.action && (fn ? fn(message) : true);
}

function floodView(world) {
  const {remains, totalDaily, waitTill, starsAmount} = searchPostsFloodOf(world);
  return {
    _: 'searchPostsFlood',
    pFlags: remains > 0 ? {query_is_free: true} : {},
    total_daily: totalDaily,
    remains,
    ...(waitTill && {wait_till: waitTill}),
    stars_amount: starsAmount
  };
}

export default {
  'contacts.getSponsoredPeers'() {
    return {_: 'contacts.sponsoredPeersEmpty'};
  },

  'messages.getSponsoredMessages'({peer}, {world, me, error}) {
    world.peerFromInput(me, peer, error);
    return {_: 'messages.sponsoredMessagesEmpty'};
  },

  'messages.getMessagesViews'({peer, id}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const views = id.map((msgId) => {
      const msg = world.message(me, target, msgId);
      return {_: 'messageViews', views: msg ? 1 : 0, forwards: 0};
    });
    return {_: 'messages.messageViews', views, ...world.peersIn(me, target)};
  },

  'messages.reportReadMetrics'({peer}, {world, me, error}) {
    world.peerFromInput(me, peer, error);
    return true;
  },

  'contacts.search'({q, limit = 20, pFlags}, {world, me, error}) {
    const needle = String(q || '').trim().toLowerCase().replace(/^@/, '');
    if(!needle) {
      throw error('SEARCH_QUERY_EMPTY');
    }
    const viewer = world.users.get(me);
    const dialogSet = new Set(world.dialogPeers(me).map(peerKey));
    const myResults = [];
    const globalResults = [];

    if(!pFlags?.broadcasts) {
      for(const user of world.users.values()) {
        if(user.id === me) {
          continue;
        }
        if(pFlags?.bots && !user.bot) {
          continue;
        }
        if(!matchesText(user, needle)) {
          continue;
        }
        const peer = peerUser(user.id);
        if(viewer.contacts.has(user.id) || dialogSet.has(peerKey(peer))) {
          myResults.push(peer);
        } else if(user.username) {
          globalResults.push(peer);
        }
      }
    }

    if(!pFlags?.bots) {
      for(const chat of world.chats.values()) {
        if(pFlags?.broadcasts && chat.kind !== 'channel') {
          continue;
        }
        if(!matchesText(chat, needle)) {
          continue;
        }
        if(chat.members.has(me) || dialogSet.has(peerKey(chat.peer))) {
          myResults.push(chat.peer);
        } else if(chat.username) {
          globalResults.push(chat.peer);
        }
      }
    }

    const mySlice = myResults.slice(0, limit);
    const globalSlice = globalResults.slice(0, limit);
    return {
      _: 'contacts.found',
      my_results: mySlice,
      results: globalSlice,
      ...world.peersIn(me, mySlice, globalSlice)
    };
  },

  'contacts.resolveUsername'({username}, {world, me, error}) {
    const needle = String(username || '').trim().replace(/^@/, '').toLowerCase();
    if(!needle) {
      throw error('USERNAME_INVALID');
    }
    for(const user of world.users.values()) {
      if(user.username?.toLowerCase() === needle) {
        const peer = peerUser(user.id);
        return {_: 'contacts.resolvedPeer', peer, ...world.peersIn(me, peer)};
      }
    }
    for(const chat of world.chats.values()) {
      if(chat.username?.toLowerCase() === needle) {
        return {_: 'contacts.resolvedPeer', peer: chat.peer, ...world.peersIn(me, chat.peer)};
      }
    }
    throw error('USERNAME_NOT_OCCUPIED');
  },

  'messages.searchGlobal'(params, context) {
    const {world, me} = context;
    const {q = '', filter, min_date = 0, max_date = 0, folder_id, pFlags, offset_id = 0, offset_peer, limit = 20} = params;
    const needle = q.trim().toLowerCase();
    const peers = world.dialogPeers(me).filter((peer) => {
      if(folder_id !== undefined && world.dialogState(me, peer).folderId !== folder_id) {
        return false;
      }
      if(pFlags?.users_only && peer._ !== 'peerUser') {
        return false;
      }
      if(pFlags?.groups_only) {
        const chat = peer._ === 'peerChannel' ? world.chats.get(peer.channel_id) : undefined;
        if(peer._ === 'peerUser' || (chat && chat.kind === 'channel')) {
          return false;
        }
      }
      if(pFlags?.broadcasts_only) {
        const chat = peer._ === 'peerChannel' ? world.chats.get(peer.channel_id) : undefined;
        if(!chat || chat.kind !== 'channel') {
          return false;
        }
      }
      return true;
    });

    const all = peers.flatMap((peer) => world.history(me, peer))
    .filter((message) => matchesSearchFilter(message, filter))
    .filter((message) => (!min_date || message.date >= min_date) && (!max_date || message.date <= max_date))
    .filter((message) => !needle || message.message.toLowerCase().includes(needle))
    .sort((a, b) => (b.date - a.date) || (b.id - a.id));

    let start = 0;
    if(offset_id) {
      const idx = all.findIndex((m) => m.id === offset_id &&
        (!offset_peer || offset_peer._ === 'inputPeerEmpty' || peerId(m.peer) === (offset_peer.user_id ?? offset_peer.chat_id ?? offset_peer.channel_id)));
      start = idx === -1 ? all.length : idx + 1;
    }
    const page = all.slice(start, start + limit);
    const messages = page.map((m) => world.messageView(me, m));
    const hasMore = start + page.length < all.length;
    const base = {messages, topics: [], ...world.peersIn(me, messages)};
    return hasMore ?
      {_: 'messages.messagesSlice', pFlags: {}, count: all.length, next_rate: page.at(-1).date, ...base} :
      {_: 'messages.messages', ...base};
  },

  'channels.checkSearchPostsFlood'(params, {world}) {
    return floodView(world);
  },

  'channels.searchPosts'({hashtag, query, offset_id = 0, limit = 30}, {world, me, error}) {
    const needle = hashtag ? `#${hashtag}`.toLowerCase() : String(query || '').trim().toLowerCase();
    if(!needle) {
      throw error('SEARCH_QUERY_EMPTY');
    }
    const matched = [...world.chats.values()]
    .filter((chat) => chat.kind === 'channel' && chat.username)
    .flatMap((chat) => chat.messages)
    .filter((message) => !message.action && message.message.toLowerCase().includes(needle))
    .sort((a, b) => (b.date - a.date) || (b.id - a.id));

    const start = offset_id ? Math.max(0, matched.findIndex((m) => m.id < offset_id)) : 0;
    const page = matched.slice(start, start + limit);
    const messages = page.map((m) => world.messageView(me, m));
    const hasMore = start + page.length < matched.length;
    const base = {messages, topics: [], ...world.peersIn(me, messages)};
    return hasMore ?
      {_: 'messages.messagesSlice', pFlags: {}, count: matched.length, next_rate: page.at(-1).date, search_flood: floodView(world), ...base} :
      {_: 'messages.messages', ...base};
  },

  'messages.getSearchResultsCalendar'({peer, saved_peer_id, filter, offset_id = 0, offset_date = 0}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const history = world.history(me, target)
    .filter((message) => matchesSearchFilter(message, filter))
    .filter((message) => (!offset_date || message.date <= offset_date) && (!offset_id || message.id < offset_id));
    const byDay = new Map();
    for(const message of history) {
      const dayStart = Math.floor(message.date / 86400) * 86400;
      const existing = byDay.get(dayStart);
      if(!existing) {
        byDay.set(dayStart, {date: message.date, min_msg_id: message.id, max_msg_id: message.id, count: 1, sample: message});
      } else {
        existing.min_msg_id = Math.min(existing.min_msg_id, message.id);
        existing.max_msg_id = Math.max(existing.max_msg_id, message.id);
        existing.count += 1;
      }
    }
    const periods = [...byDay.values()].map(({date, min_msg_id, max_msg_id, count}) => ({
      _: 'searchResultsCalendarPeriod',
      date,
      min_msg_id,
      max_msg_id,
      count
    }));
    const messages = [...byDay.values()].map((entry) => world.messageView(me, entry.sample));
    const oldest = history.at(-1);
    return {
      _: 'messages.searchResultsCalendar',
      pFlags: {},
      count: history.length,
      min_date: oldest?.date ?? 0,
      min_msg_id: oldest?.id ?? 0,
      periods,
      messages,
      ...world.peersIn(me, target, messages)
    };
  },

  'messages.getSearchResultsPositions'({peer, filter, offset_id = 0, limit = 1000}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    const matched = world.history(me, target)
    .filter((message) => matchesSearchFilter(message, filter))
    .filter((message) => !offset_id || message.id < offset_id);
    const slice = matched.slice(0, limit);
    return {
      _: 'messages.searchResultsPositions',
      count: matched.length,
      positions: slice.map((message, offset) => ({
        _: 'searchResultPosition',
        msg_id: message.id,
        date: message.date,
        offset
      }))
    };
  },

  'channels.getSendAs'({peer}, {world, me, error}) {
    world.peerFromInput(me, peer, error);
    const selfPeer = peerUser(me);
    return {
      _: 'channels.sendAsPeers',
      peers: [{_: 'sendAsPeer', pFlags: {}, peer: selfPeer}],
      ...world.peersIn(me, selfPeer)
    };
  },

  'channels.getParticipants'({channel, filter, offset = 0, limit = 30}, context) {
    const {world, me} = context;
    const chat = channelOf(context, channel);
    const query = filter?._ === 'channelParticipantsSearch' ? String(filter.q || '').toLowerCase() : '';
    const memberIds = [...chat.members].filter((userId) => {
      if(!query) {
        return true;
      }
      return matchesText(world.users.get(userId), query);
    });
    const slice = memberIds.slice(offset, offset + limit);
    const participants = slice.map((userId) => {
      if(userId === chat.creatorId) {
        return {
          _: 'channelParticipantCreator',
          pFlags: {},
          user_id: userId,
          admin_rights: role(chat, userId).adminRights ?? {_: 'chatAdminRights', pFlags: {change_info: true}}
        };
      }
      if(userId === me) {
        return {
          _: 'channelParticipantSelf',
          pFlags: {},
          user_id: userId,
          inviter_id: chat.creatorId,
          date: chat.date
        };
      }
      return {_: 'channelParticipant', pFlags: {}, user_id: userId, date: chat.date};
    });
    return {
      _: 'channels.channelParticipants',
      count: memberIds.length,
      participants,
      chats: [world.chatView(me, chat.id)],
      users: slice.map((userId) => world.userView(me, userId))
    };
  },

  'help.getDeepLinkInfo'({path}, {world}) {
    return deepLinkInfoOf(world, path);
  },

  'account.getWebAuthorizations'() {
    return {_: 'account.webAuthorizations', authorizations: [], users: []};
  },

  'account.getConnectedBots'() {
    return {_: 'account.connectedBots', connected_bots: [], users: []};
  },

  'payments.getStarsStatus'({pFlags}) {
    const balance = pFlags?.ton ?
      {_: 'starsTonAmount', amount: 0} :
      {_: 'starsAmount', amount: 0, nanos: 0};
    return {_: 'payments.starsStatus', pFlags: {}, balance, chats: [], users: []};
  },

  'stories.getPeerStories'({peer}, {world, me, error}) {
    const target = world.peerFromInput(me, peer, error);
    return {
      _: 'stories.peerStories',
      stories: {_: 'peerStories', peer: target, stories: []},
      ...world.peersIn(me, target)
    };
  },

  'messages.checkChatInvite'({hash}, {world, me, error}) {
    if(!hash) {
      throw error('INVITE_HASH_EMPTY');
    }
    const found = findInvite(world, hash);
    if(!found || found.invite.revoked) {
      throw error('INVITE_HASH_EXPIRED');
    }
    const {chat, invite} = found;
    if(chat.members.has(me)) {
      return {_: 'chatInviteAlready', chat: world.chatView(me, chat.id)};
    }
    return {
      _: 'chatInvite',
      pFlags: {
        ...(isChannel(chat) && {channel: true}),
        ...(chat.kind === 'channel' && {broadcast: true}),
        ...(chat.kind === 'supergroup' && {megagroup: true}),
        ...(invite.requestNeeded && {request_needed: true})
      },
      title: chat.title,
      ...(chat.about && {about: chat.about}),
      photo: chatPhotoView(chat.photo)._ === 'chatPhotoEmpty' ? {_: 'photoEmpty', id: 0} : chat.photo,
      participants_count: chat.members.size,
      color: 0
    };
  },

  'messages.importChatInvite'({hash}, {world, me, server, error}) {
    if(!hash) {
      throw error('INVITE_HASH_EMPTY');
    }
    const found = findInvite(world, hash);
    if(!found || found.invite.revoked) {
      throw error('INVITE_HASH_EXPIRED');
    }
    const {chat} = found;
    if(chat.members.has(me)) {
      throw error('USER_ALREADY_PARTICIPANT');
    }
    const {updates} = addMembers(world, chat, chat.creatorId, [me]);
    return {_: 'messages.chatInviteJoinResultOk', updates: server.updates(me, updates)};
  }
};
