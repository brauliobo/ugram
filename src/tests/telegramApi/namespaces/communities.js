import {peerKey} from '../world/entities';
import {canAdminister} from '../world/groups';

function communityOf({world, me, error}, input) {
  const target = world.peerFromInput(me, input, error);
  const chat = world.chats.get(target.channel_id);
  if(chat?.kind !== 'community') {
    throw error('CHANNEL_INVALID');
  }
  return chat;
}

function setPeerCommunityLink(world, community, peer, visible) {
  community.linkedPeers ??= [];
  const pk = peerKey(peer);
  const existing = community.linkedPeers.find((entry) => peerKey(entry.peer) === pk);
  if(existing) {
    existing.visible = visible;
  } else {
    community.linkedPeers.push({_: 'communityPeer', pFlags: {}, visible, peer});
  }
  if(peer._ === 'peerChannel') {
    const linked = world.chats.get(peer.channel_id);
    if(linked) linked.linkedCommunityId = community.id;
  } else if(peer._ === 'peerUser') {
    const linkedUser = world.users.get(peer.user_id);
    if(linkedUser) linkedUser.linkedCommunityId = community.id;
  }
}

function removePeerCommunityLink(world, community, peer) {
  const pk = peerKey(peer);
  community.linkedPeers = (community.linkedPeers || []).filter((entry) => peerKey(entry.peer) !== pk);
  if(peer._ === 'peerChannel') {
    const linked = world.chats.get(peer.channel_id);
    if(linked && linked.linkedCommunityId === community.id) {
      linked.linkedCommunityId = undefined;
    }
  } else if(peer._ === 'peerUser') {
    const linkedUser = world.users.get(peer.user_id);
    if(linkedUser && linkedUser.linkedCommunityId === community.id) {
      linkedUser.linkedCommunityId = undefined;
    }
  }
}

export default {
  'communities.create'({pFlags, title, about, peer}, {server, world, me, error}) {
    if(!String(title || '').trim()) {
      throw error('CHAT_TITLE_EMPTY');
    }
    const target = world.peerFromInput(me, peer, error);
    const community = world.addCommunity({
      title: String(title).trim(),
      creator: world.users.get(me),
      linkedPeers: [{peer: target, visible: !pFlags?.hidden}]
    });
    if(about) {
      community.about = String(about);
    }
    return server.updates(me, [{_: 'updateChannel', channel_id: community.id}]);
  },

  'communities.togglePeerLink'({pFlags, community, peer}, context) {
    const {world, me, error} = context;
    const chat = communityOf(context, community);
    const target = world.peerFromInput(me, peer, error);
    if(pFlags?.deleted) {
      const targetCreator = target._ === 'peerChannel' ?
        world.chats.get(target.channel_id)?.creatorId === me :
        world.users.get(target.user_id)?.ownerId === me;
      if(!canAdminister(chat, me, 'change_info') && !targetCreator) {
        throw error('CHAT_ADMIN_REQUIRED');
      }
      removePeerCommunityLink(world, chat, target);
      return true;
    }
    const visible = !pFlags?.hidden;
    const canManage = canAdminister(chat, me, 'manage_linked_peers') || canAdminister(chat, me, 'change_info') || !chat.defaultRights?.pFlags?.manage_linked_peers;
    if(!canManage) {
      chat.peerLinkRequests ??= [];
      if(!chat.peerLinkRequests.some((r) => peerKey(r.peer) === peerKey(target))) {
        chat.peerLinkRequests.push({peer: target, requestedById: me, visible, date: world.now});
      }
      throw error('COMMUNITY_REQUEST_CREATED');
    }
    setPeerCommunityLink(world, chat, target, visible);
    return true;
  },

  'communities.togglePeerLinkRequestApproval'({pFlags, community, peer}, context) {
    const {world, me, error} = context;
    const chat = communityOf(context, community);
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const target = world.peerFromInput(me, peer, error);
    const pk = peerKey(target);
    chat.peerLinkRequests ??= [];
    const idx = chat.peerLinkRequests.findIndex((r) => peerKey(r.peer) === pk);
    const entry = idx === -1 ? undefined : chat.peerLinkRequests.splice(idx, 1)[0];
    if(!pFlags?.reject) {
      setPeerCommunityLink(world, chat, target, entry?.visible !== false);
    }
    return true;
  },

  'communities.toggleAllPeerLinkRequestApproval'({pFlags, community}, context) {
    const {world, me, error} = context;
    const chat = communityOf(context, community);
    if(!canAdminister(chat, me, 'change_info')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const pending = chat.peerLinkRequests || [];
    chat.peerLinkRequests = [];
    if(!pFlags?.reject) {
      for(const entry of pending) {
        setPeerCommunityLink(world, chat, entry.peer, entry.visible !== false);
      }
    }
    return true;
  },

  'communities.getJoinedCommunities'(params, {world, me}) {
    const chats = [...world.chats.values()]
    .filter((chat) => chat.kind === 'community' && chat.members.has(me))
    .map((chat) => world.chatView(me, chat.id));
    return {_: 'messages.chats', chats};
  },

  'communities.toggleCommunityCollapsedInDialogs'({pFlags, community}, {server, world, me, error}) {
    const target = world.peerFromInput(me, community, error);
    const chat = world.chats.get(target.channel_id);
    if(chat?.kind !== 'community') {
      throw error('CHANNEL_INVALID');
    }
    if(!chat.members.has(me)) {
      throw error('CHANNEL_PRIVATE');
    }
    chat.collapsedInDialogs = !!pFlags?.collapsed;
    return server.updates(me, [{_: 'updateChannel', channel_id: chat.id}]);
  },

  'communities.getParticipantJoinedChats'({community, participant}, {world, me, error}) {
    const target = world.peerFromInput(me, community, error);
    const chat = world.chats.get(target.channel_id);
    if(chat?.kind !== 'community') {
      throw error('CHANNEL_INVALID');
    }
    const participantPeer = world.peerFromInput(me, participant, error);
    const participantId = participantPeer.user_id;
    const creatorChatIds = [];
    const joinedChatIds = [];
    const linkedChats = [];
    for(const entry of chat.linkedPeers || []) {
      if(entry.peer?._ !== 'peerChannel') {
        continue;
      }
      const linked = world.chats.get(entry.peer.channel_id);
      if(!linked || !linked.members.has(participantId)) {
        continue;
      }
      joinedChatIds.push(linked.id);
      if(linked.creatorId === participantId) {
        creatorChatIds.push(linked.id);
      }
      linkedChats.push(entry.peer);
    }
    return {
      _: 'communities.participantJoinedChats',
      creator_chat_ids: creatorChatIds,
      joined_chat_ids: joinedChatIds,
      ...world.peersIn(me, linkedChats)
    };
  },

  'communities.toggleParticipantBanned'({pFlags, community, participant}, context) {
    const {world, me, error} = context;
    const chat = communityOf(context, community);
    if(!canAdminister(chat, me, 'ban_users')) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    const participantPeer = world.peerFromInput(me, participant, error);
    const userId = participantPeer.user_id;
    const unban = !!pFlags?.unban;
    if(unban) {
      chat.banned?.delete(userId);
    } else {
      chat.members.delete(userId);
      chat.banned ??= new Map();
      chat.banned.set(userId, {rights: {_: 'chatBannedRights', pFlags: {view_messages: true}, until_date: 0x7fffffff}, kickedBy: me, date: world.now});
    }
    return true;
  },

  'communities.getPeerLinkRequests'({community, offset = '', limit = 100}, {world, me, error}) {
    const target = world.peerFromInput(me, community, error);
    const chat = world.chats.get(target.channel_id);
    if(chat?.kind !== 'community' || !chat.members.has(me)) {
      throw new Error('Peer link requests require a community the account belongs to');
    }
    const all = chat.peerLinkRequests || [];
    const start = offset ? Number(offset) || 0 : 0;
    const pageSize = Math.min(limit || 100, chat.peerLinkRequestPageSize || 100);
    const slice = all.slice(start, start + pageSize);
    const nextOffset = start + slice.length < all.length ? String(start + slice.length) : undefined;
    const requests = slice.map((request) => ({
      _: 'communityPeerRequest',
      pFlags: {...(request.visible !== false && {visible: true})},
      peer: request.peer,
      requested_by: request.requestedById,
      date: request.date ?? world.now
    }));
    const peers = world.peersIn(me, requests);
    const requestedByIds = new Set(requests.map((request) => request.requested_by));
    const seenUserIds = new Set(peers.users.map((user) => user.id));
    for(const userId of requestedByIds) {
      if(!seenUserIds.has(userId) && world.users.has(userId)) {
        seenUserIds.add(userId);
        peers.users.push(world.userView(me, userId));
      }
    }
    return {
      _: 'communities.peerLinkRequests',
      pFlags: {},
      total_count: all.length,
      requests,
      ...(nextOffset ? {next_offset: nextOffset} : {}),
      ...peers
    };
  }
};
