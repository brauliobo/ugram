import {dialogFilters, moveToFolder, pinnedOrder, reorderDialogFilters, reorderPinned, setDialogFilter, setGlobalPrivacy, setNotifySettings, setPinned, setUnreadMark, suggestedFilters} from '../world/chatlist';

const MAX_PINNED_DIALOGS = 5;

function dialogPeer({world, me, error}, input) {
  if(input?._ === 'inputDialogPeerCommunity') {
    const channel = input.community;
    return world.peerFromInput(me, {
      _: 'inputPeerChannel',
      channel_id: channel?.channel_id,
      access_hash: channel?.access_hash
    }, error);
  }
  if(input?._ !== 'inputDialogPeer') {
    throw error('PEER_ID_INVALID');
  }
  return world.peerFromInput(me, input.peer, error);
}

export default {
  'messages.getDialogFilters'(params, {world, me}) {
    const account = world.account(me);
    return {
      _: 'messages.dialogFilters',
      pFlags: account.filterTagsEnabled ? {tags_enabled: true} : {},
      filters: [{_: 'dialogFilterDefault'}, ...dialogFilters(world, me)]
    };
  },

  'messages.getSuggestedDialogFilters'(params, {world, me}) {
    return suggestedFilters(world, me);
  },

  'messages.updateDialogFilter'({id, filter}, {world, me, error}) {
    if(!filter) {
      if(id < 2 || !dialogFilters(world, me).some((item) => item.id === id)) {
        throw error('FILTER_ID_INVALID');
      }
      setDialogFilter(world, me, id, undefined, {notify: false});
      return true;
    }
    if(id < 2 || filter.id !== id) {
      throw error('FILTER_ID_INVALID');
    }
    if(!filter.title?.text?.trim()) {
      throw error('FILTER_TITLE_EMPTY');
    }
    const pFlags = filter.pFlags || {};
    const hasCategory = pFlags.contacts || pFlags.non_contacts || pFlags.groups || pFlags.broadcasts || pFlags.bots;
    if(!filter.include_peers?.length && !filter.pinned_peers?.length && !hasCategory) {
      throw error('FILTER_INCLUDE_EMPTY');
    }
    for(const inputPeer of [...(filter.pinned_peers || []), ...(filter.include_peers || []), ...(filter.exclude_peers || [])]) {
      world.peerFromInput(me, inputPeer, error);
    }
    setDialogFilter(world, me, id, filter, {notify: false});
    const suggested = suggestedFilters(world, me);
    const idx = suggested.findIndex((item) => item.filter.id === id);
    if(idx !== -1) {
      suggested.splice(idx, 1);
    }
    return true;
  },

  'messages.updateDialogFiltersOrder'({order = []}, {world, me, error}) {
    const existing = new Set(dialogFilters(world, me).map((item) => item.id));
    if(order.some((id) => id !== 0 && !existing.has(id))) {
      throw error('FILTER_ID_INVALID');
    }
    reorderDialogFilters(world, me, order, {notify: false});
    return true;
  },

  'messages.toggleDialogFilterTags'({enabled}, {world, me}) {
    world.account(me).filterTagsEnabled = !!enabled;
    return true;
  },

  'messages.toggleDialogPin'({pFlags, peer}, context) {
    const {world, me, error} = context;
    const target = dialogPeer(context, peer);
    const state = world.dialogState(me, target);
    const pinned = !!pFlags?.pinned;
    const defaultLimit = world.users.get(me)?.premium ?
      (world.appConfig?.dialogs_pinned_limit_premium ?? 10) :
      (world.appConfig?.dialogs_pinned_limit_default ?? MAX_PINNED_DIALOGS);
    const limit = state.folderId ? MAX_PINNED_DIALOGS : defaultLimit;
    if(pinned && !state.pinned && pinnedOrder(world, me, state.folderId).length >= limit) {
      throw error('PINNED_DIALOGS_TOO_MUCH');
    }
    setPinned(world, me, target, pinned);
    return true;
  },

  'messages.reorderPinnedDialogs'({pFlags, folder_id, order}, context) {
    const peers = order.map((input) => dialogPeer(context, input));
    reorderPinned(context.world, context.me, folder_id, peers, {force: !!pFlags?.force});
    return true;
  },

  'account.updateNotifySettings'({peer, settings}, {world, me, error}) {
    if(peer?._ === 'inputNotifyPeer') {
      const target = world.peerFromInput(me, peer.peer, error);
      setNotifySettings(world, me, target, settings);
      return true;
    }
    if(peer?._ === 'inputNotifyCommunity') {
      const target = world.peerFromInput(me, peer.community, error);
      setNotifySettings(world, me, target, settings);
      return true;
    }
    const notifyType = {
      inputNotifyUsers: 'notifyUsers',
      inputNotifyChats: 'notifyChats',
      inputNotifyBroadcasts: 'notifyBroadcasts'
    }[peer?._];
    if(!notifyType) {
      throw error('PEER_ID_INVALID');
    }
    setNotifySettings(world, me, notifyType, settings);
    return true;
  },

  'messages.getDialogUnreadMarks'(_, {world, me}) {
    return [...world.account(me).dialogs.values()].filter((state) => state.unreadMark)
    .map(({peer}) => ({_: 'dialogPeer', peer}));
  },

  'messages.markDialogUnread'({pFlags, peer}, context) {
    const target = dialogPeer(context, peer);
    setUnreadMark(context.world, context.me, target, !!pFlags?.unread);
    return true;
  },

  'folders.editPeerFolders'({folder_peers = []}, {server, world, me, error}) {
    const updates = folder_peers.map(({peer, folder_id}) => {
      if(folder_id !== 0 && folder_id !== 1) {
        throw error('FOLDER_ID_INVALID');
      }
      return moveToFolder(world, me, world.peerFromInput(me, peer, error), folder_id, {notify: false});
    });
    updates.forEach((update) => world.publish(me, update));
    return server.updates(me, updates);
  },

  'account.setGlobalPrivacySettings'({settings}, {world, me, error}) {
    const user = world.users.get(me);
    const wantsPremium = !!settings?.pFlags?.new_noncontact_peers_require_premium ||
      !!Number(settings?.noncontact_peers_paid_stars || 0) ||
      !!settings?.disallowed_gifts ||
      !!settings?.pFlags?.display_gifts_button;
    if(wantsPremium && !user.premium) {
      throw error('PREMIUM_ACCOUNT_REQUIRED');
    }
    return setGlobalPrivacy(world, me, settings);
  }
};
