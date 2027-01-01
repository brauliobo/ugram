import {dialogFilters, moveToFolder, pinnedOrder, reorderPinned, setGlobalPrivacy, setNotifySettings, setPinned, setUnreadMark} from '../world/chatlist';

const MAX_PINNED_DIALOGS = 5;

function dialogPeer({world, me, error}, input) {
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
    return world.account(me).suggestedFilters ?? [];
  },

  'messages.toggleDialogPin'({pFlags, peer}, context) {
    const {world, me, error} = context;
    const target = dialogPeer(context, peer);
    const state = world.dialogState(me, target);
    const pinned = !!pFlags?.pinned;
    if(pinned && !state.pinned && pinnedOrder(world, me, state.folderId).length >= MAX_PINNED_DIALOGS) {
      throw error('PINNED_DIALOGS_TOO_MUCH');
    }
    setPinned(world, me, target, pinned);
    return true;
  },

  'messages.reorderPinnedDialogs'({pFlags, folder_id = 0, order = []}, context) {
    const peers = order.map((input) => dialogPeer(context, input));
    reorderPinned(context.world, context.me, folder_id, peers, {force: !!pFlags?.force});
    return true;
  },

  'account.updateNotifySettings'({peer, settings}, {world, me, error}) {
    if(peer?._ !== 'inputNotifyPeer') {
      return true;
    }
    const target = world.peerFromInput(me, peer.peer, error);
    setNotifySettings(world, me, target, settings);
    return true;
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

  'account.setGlobalPrivacySettings'({settings}, {world, me}) {
    return setGlobalPrivacy(world, me, settings);
  }
};
