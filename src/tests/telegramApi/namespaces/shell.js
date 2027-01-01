import {peerUser} from '../world/entities';
import {addMembers, chatPhotoView, isChannel} from '../world/groups';
import {deepLinkInfoOf, searchPostsFloodOf} from '../world/shell';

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
  'messages.reportReadMetrics'({peer}, {world, me, error}) {
    world.peerFromInput(me, peer, error);
    return true;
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

  'help.getDeepLinkInfo'({path}, {world}) {
    return deepLinkInfoOf(world, path);
  },

  'messages.getDefaultHistoryTTL'() {
    return {_: 'defaultHistoryTTL', period: 0};
  },

  'account.getPasskeys'() {
    return {_: 'account.passkeys', passkeys: []};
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
