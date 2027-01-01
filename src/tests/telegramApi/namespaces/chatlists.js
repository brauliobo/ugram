import {peerKey} from '../world/entities';
import {
  chatlistInvitesMap,
  dialogFilters,
  inviteView,
  isPeerShareableInChatlist,
  normalizeChatlistSlug,
  setDialogFilter,
  toInputPeer
} from '../world/chatlist';

const MAX_SHARED_CHATLISTS = 10;
const MAX_INVITE_PEERS = 100;

function filterById(world, userId, chatlist, error) {
  const id = chatlist?.filter_id;
  const filter = dialogFilters(world, userId).find((item) => item.id === id);
  if(!filter) {
    throw error('FILTER_ID_INVALID');
  }
  return filter;
}

function joinPeersForUser(world, userId, peers) {
  for(const peer of peers) {
    world.dialogState(userId, peer);
    if(peer._ === 'peerChannel' || peer._ === 'peerChat') {
      const chat = world.chats.get(peer.channel_id ?? peer.chat_id);
      if(chat) {
        chat.members.add(userId);
        chat.banned?.delete(userId);
      }
    }
  }
}

export default {
  'chatlists.exportChatlistInvite'({chatlist, title, peers = []}, {world, me, error}) {
    const filter = filterById(world, me, chatlist, error);
    const resolved = peers.map((input) => world.peerFromInput(me, input, error));
    const shareable = resolved.filter((peer) => isPeerShareableInChatlist(world, me, peer));
    if(!shareable.length) {
      throw error('PEERS_LIST_EMPTY');
    }
    if(shareable.length > MAX_INVITE_PEERS) {
      throw error('INVITE_PEERS_TOO_MUCH');
    }
    const existingChatlists = dialogFilters(world, me).filter((f) => f._ === 'dialogFilterChatlist').length;
    if(filter._ !== 'dialogFilterChatlist' && existingChatlists >= MAX_SHARED_CHATLISTS) {
      throw error('CHATLISTS_TOO_MUCH');
    }
    const invites = chatlistInvitesMap(world);
    const slug = `chatlist-${++world.nextUid}`;
    const invite = {
      slug,
      url: `https://t.me/addlist/${slug}`,
      title: title || filter.title?.text || '',
      peers: shareable,
      ownerId: me,
      filterId: filter.id
    };
    invites.set(slug, invite);
    const updatedFilter = setDialogFilter(world, me, filter.id, {
      ...filter,
      _: 'dialogFilterChatlist',
      pFlags: {...filter.pFlags, has_my_invites: true}
    }, {notify: false});
    return {
      _: 'chatlists.exportedChatlistInvite',
      filter: updatedFilter,
      invite: inviteView(invite)
    };
  },

  'chatlists.getExportedInvites'({chatlist}, {world, me, error}) {
    const filter = filterById(world, me, chatlist, error);
    if(filter._ !== 'dialogFilterChatlist') {
      throw error('FILTER_NOT_SUPPORTED');
    }
    const invites = [...chatlistInvitesMap(world).values()]
    .filter((invite) => invite.ownerId === me && invite.filterId === filter.id);
    const allPeers = invites.flatMap((invite) => invite.peers);
    return {
      _: 'chatlists.exportedInvites',
      invites: invites.map(inviteView),
      ...world.peersIn(me, allPeers)
    };
  },

  'chatlists.editExportedInvite'({chatlist, slug, title, peers}, {world, me, error}) {
    const filter = filterById(world, me, chatlist, error);
    if(filter._ !== 'dialogFilterChatlist') {
      throw error('FILTER_NOT_SUPPORTED');
    }
    const key = normalizeChatlistSlug(slug);
    if(!key) {
      throw error('INVITE_SLUG_EMPTY');
    }
    const invite = chatlistInvitesMap(world).get(key);
    if(!invite || invite.ownerId !== me || invite.filterId !== filter.id) {
      throw error('INVITE_SLUG_EXPIRED');
    }
    if(peers) {
      const resolved = peers.map((input) => world.peerFromInput(me, input, error));
      if(!resolved.length) {
        throw error('PEERS_LIST_EMPTY');
      }
      if(resolved.length > MAX_INVITE_PEERS) {
        throw error('INVITE_PEERS_TOO_MUCH');
      }
      invite.peers = resolved;
    }
    if(title !== undefined) {
      invite.title = title;
    }
    return inviteView(invite);
  },

  'chatlists.deleteExportedInvite'({chatlist, slug}, {world, me, error}) {
    const filter = filterById(world, me, chatlist, error);
    const key = normalizeChatlistSlug(slug);
    if(!key) {
      throw error('INVITE_SLUG_EMPTY');
    }
    const invites = chatlistInvitesMap(world);
    const invite = invites.get(key);
    if(!invite || invite.ownerId !== me || invite.filterId !== filter.id) {
      throw error('INVITE_SLUG_EXPIRED');
    }
    invites.delete(key);
    return true;
  },

  'chatlists.checkChatlistInvite'({slug}, {world, me, error}) {
    const key = normalizeChatlistSlug(slug);
    if(!key) {
      throw error('INVITE_SLUG_EMPTY');
    }
    const invite = chatlistInvitesMap(world).get(key);
    if(!invite) {
      throw error('INVITE_SLUG_EXPIRED');
    }
    const joined = world.account(me).joinedChatlists?.get(invite.slug);
    if(joined) {
      const filter = dialogFilters(world, me).find((f) => f.id === joined.filterId);
      if(filter) {
        const included = new Set(filter.include_peers.map((input) => peerKey(world.peerFromInput(me, input, error))));
        const alreadyPeers = invite.peers.filter((peer) => included.has(peerKey(peer)));
        const missingPeers = invite.peers.filter((peer) => !included.has(peerKey(peer)));
        return {
          _: 'chatlists.chatlistInviteAlready',
          filter_id: filter.id,
          missing_peers: missingPeers,
          already_peers: alreadyPeers,
          ...world.peersIn(me, missingPeers, alreadyPeers)
        };
      }
    }
    return {
      _: 'chatlists.chatlistInvite',
      pFlags: {},
      title: {_: 'textWithEntities', text: invite.title, entities: []},
      peers: invite.peers,
      ...world.peersIn(me, invite.peers)
    };
  },

  'chatlists.joinChatlistInvite'({slug, peers = []}, {server, world, me, error}) {
    const key = normalizeChatlistSlug(slug);
    if(!key) {
      throw error('INVITE_SLUG_EMPTY');
    }
    const invite = chatlistInvitesMap(world).get(key);
    if(!invite) {
      throw error('INVITE_SLUG_EXPIRED');
    }
    const selected = peers.map((input) => world.peerFromInput(me, input, error));
    if(!selected.length) {
      throw error('PEERS_LIST_EMPTY');
    }
    joinPeersForUser(world, me, selected);
    const account = world.account(me);
    account.joinedChatlists ??= new Map();
    const existing = account.joinedChatlists.get(invite.slug);
    const existingFilter = existing && dialogFilters(world, me).find((f) => f.id === existing.filterId);
    let filterId = existingFilter?.id;
    let includePeers = selected;
    if(existingFilter) {
      const current = existingFilter.include_peers.map((input) => world.peerFromInput(me, input, error));
      const seen = new Set(current.map(peerKey));
      includePeers = [...current, ...selected.filter((p) => !seen.has(peerKey(p)))];
    } else {
      const usedIds = new Set(dialogFilters(world, me).map((f) => f.id));
      filterId = 2;
      while(usedIds.has(filterId)) {
        filterId++;
      }
      account.joinedChatlists.set(invite.slug, {filterId, slug: invite.slug, hiddenKeys: new Set()});
    }
    const filter = setDialogFilter(world, me, filterId, {
      _: 'dialogFilterChatlist',
      pFlags: {},
      title: invite.title,
      include_peers: includePeers.map((p) => toInputPeer(world, me, p))
    }, {notify: false});
    const update = {_: 'updateDialogFilter', id: filter.id, filter};
    return server.updates(me, [update]);
  },

  'chatlists.getChatlistUpdates'({chatlist}, {world, me, error}) {
    const filter = filterById(world, me, chatlist, error);
    if(filter._ !== 'dialogFilterChatlist') {
      throw error('FILTER_NOT_SUPPORTED');
    }
    const joined = [...(world.account(me).joinedChatlists?.values() ?? [])]
    .find((entry) => entry.filterId === filter.id);
    const invite = joined && chatlistInvitesMap(world).get(joined.slug);
    if(!invite) {
      return {_: 'chatlists.chatlistUpdates', missing_peers: [], chats: [], users: []};
    }
    const included = new Set(filter.include_peers.map((input) => peerKey(world.peerFromInput(me, input, error))));
    const hidden = joined.hiddenKeys ?? new Set();
    const missing = invite.peers.filter((peer) => {
      const pk = peerKey(peer);
      return !included.has(pk) && !hidden.has(pk);
    });
    return {
      _: 'chatlists.chatlistUpdates',
      missing_peers: missing,
      ...world.peersIn(me, missing)
    };
  },

  'chatlists.joinChatlistUpdates'({chatlist, peers = []}, {server, world, me, error}) {
    const filter = filterById(world, me, chatlist, error);
    if(filter._ !== 'dialogFilterChatlist') {
      throw error('FILTER_NOT_SUPPORTED');
    }
    const added = peers.map((input) => world.peerFromInput(me, input, error));
    if(!added.length) {
      throw error('PEERS_LIST_EMPTY');
    }
    joinPeersForUser(world, me, added);
    const current = filter.include_peers.map((input) => world.peerFromInput(me, input, error));
    const seen = new Set(current.map(peerKey));
    const merged = [...current, ...added.filter((p) => !seen.has(peerKey(p)))];
    const updated = setDialogFilter(world, me, filter.id, {
      ...filter,
      include_peers: merged.map((p) => toInputPeer(world, me, p))
    }, {notify: false});
    return server.updates(me, [{_: 'updateDialogFilter', id: filter.id, filter: updated}]);
  },

  'chatlists.hideChatlistUpdates'({chatlist}, {world, me, error}) {
    const filter = filterById(world, me, chatlist, error);
    if(filter._ !== 'dialogFilterChatlist') {
      throw error('FILTER_NOT_SUPPORTED');
    }
    const joined = [...(world.account(me).joinedChatlists?.values() ?? [])]
    .find((entry) => entry.filterId === filter.id);
    const invite = joined && chatlistInvitesMap(world).get(joined.slug);
    if(joined && invite) {
      joined.hiddenKeys ??= new Set();
      invite.peers.forEach((peer) => joined.hiddenKeys.add(peerKey(peer)));
    }
    return true;
  },

  'chatlists.getLeaveChatlistSuggestions'({chatlist}, {world, me, error}) {
    const filter = filterById(world, me, chatlist, error);
    if(filter._ !== 'dialogFilterChatlist') {
      throw error('FILTER_NOT_SUPPORTED');
    }
    return filter.include_peers.map((input) => world.peerFromInput(me, input, error));
  },

  'chatlists.leaveChatlist'({chatlist, peers = []}, {server, world, me, error}) {
    const filter = filterById(world, me, chatlist, error);
    if(filter._ !== 'dialogFilterChatlist') {
      throw error('FILTER_NOT_SUPPORTED');
    }
    for(const input of peers) {
      const peer = world.peerFromInput(me, input, error);
      const pk = peerKey(peer);
      world.account(me).dialogs.delete(pk);
      if(peer._ === 'peerChannel' || peer._ === 'peerChat') {
        const chat = world.chats.get(peer.channel_id ?? peer.chat_id);
        chat?.members.delete(me);
      }
    }
    const joined = world.account(me).joinedChatlists;
    if(joined) {
      for(const [slug, entry] of joined) {
        if(entry.filterId === filter.id) {
          joined.delete(slug);
        }
      }
    }
    setDialogFilter(world, me, filter.id, undefined, {notify: false});
    return server.updates(me, [{_: 'updateDialogFilter', id: filter.id}]);
  }
};
