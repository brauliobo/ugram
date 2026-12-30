import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import getParticipantsCount from '@appManagers/utils/chats/getParticipantsCount';
import hasRights from '@appManagers/utils/chats/hasRights';

export const SharedFolderRejection = {
  bot: 'bot',
  channel: 'channel',
  group: 'group',
  minimum: 'minimum',
  private: 'private',
  unavailable: 'unavailable'
};

export function createSharedFolderTabProps(options) {
  return options;
}

function peerKey(peerId) {
  return String(peerId);
}

function uniquePeerIds(peerIds) {
  const seen = new Set();
  return peerIds.filter((peerId) => {
    const key = peerKey(peerId);
    if(seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function samePeerIds(left, right) {
  return left.length === right.length && left.every((peerId) => right.some((otherPeerId) => peerKey(peerId) === peerKey(otherPeerId)));
}

function getIncludedPeerIds(filter) {
  return filter.includePeerIds || [];
}

function getInvitePeerIds(invite) {
  return invite?.peers.map(getPeerId) || [];
}

function getCandidatePeerIds(filter, selectedPeerIds) {
  return uniquePeerIds(selectedPeerIds.concat(getIncludedPeerIds(filter)));
}

export function canSelectSharedFolderPeer(peer, hasInvite) {
  if(!peer || !hasInvite || peer._ === 'user') return false;
  return !!getPeerActiveUsernames(peer).length || hasRights(peer, 'invite_links');
}

export function getSharedFolderPeerRejection(peer) {
  if(!peer) return SharedFolderRejection.unavailable;
  if(peer._ === 'user') return peer.pFlags?.bot ? SharedFolderRejection.bot : SharedFolderRejection.private;
  return peer.pFlags?.broadcast ? SharedFolderRejection.channel : SharedFolderRejection.group;
}

export function createSharedFolderController(options) {
  const listeners = new Set();
  let disposed = false;
  let filter = options.payload.filter;
  let chatlistInvite = options.payload.chatlistInvite;
  let selectedPeerIds = uniquePeerIds(getInvitePeerIds(chatlistInvite));
  let rows = [];
  let isLoading = false;
  let isSaving = false;
  let isDeleting = false;
  let loadError;
  let actionError;
  let loadRevision = 0;
  let hasLoaded = false;

  const getSnapshot = () => ({
    filter,
    chatlistInvite,
    rows: rows.slice(),
    selectedPeerIds: selectedPeerIds.slice(),
    titleText: filter.title.text,
    selectedCount: selectedPeerIds.length,
    isDirty: !!chatlistInvite && !samePeerIds(selectedPeerIds, getInvitePeerIds(chatlistInvite)),
    isLoading,
    isSaving,
    isDeleting,
    loadError,
    actionError
  });

  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const setActionState = (saving, deleting, error) => {
    isSaving = saving;
    isDeleting = deleting;
    actionError = error;
    emit();
  };

  const loadPeerRow = async(peerId) => {
    const peer = await options.managers.appPeersManager.getPeer(peerId);
    const canSelect = canSelectSharedFolderPeer(peer, !!chatlistInvite);
    let participantsCount;
    if(canSelect && peer._ !== 'user') {
      const full = await options.managers.appProfileManager.getCachedFullChat(peer.id);
      participantsCount = full ?
        getParticipantsCount(full) :
        peer.participants_count || peer.participants?.participants.length || 1;
    }
    return {
      peerId,
      peer,
      canSelect,
      participantsCount,
      selected: selectedPeerIds.some((selectedPeerId) => peerKey(selectedPeerId) === peerKey(peerId))
    };
  };

  const load = async() => {
    const revision = ++loadRevision;
    loadError = undefined;
    if(!hasLoaded) {
      isLoading = true;
      emit();
    }
    try {
      const peerRows = await Promise.all(getCandidatePeerIds(filter, selectedPeerIds).map(loadPeerRow));
      if(disposed || revision !== loadRevision) return;
      rows = peerRows.sort((left, right) => {
        const leftRank = left.selected ? 2 : Number(left.canSelect);
        const rightRank = right.selected ? 2 : Number(right.canSelect);
        return rightRank - leftRank;
      });
      hasLoaded = true;
    } catch(error) {
      if(disposed || revision !== loadRevision) return;
      loadError = error;
      if(!hasLoaded) {
        rows = [];
      }
    } finally {
      if(!disposed && revision === loadRevision) {
        isLoading = false;
        emit();
      }
    }
  };

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    load,
    updateFilter(nextFilter) {
      if(nextFilter.id !== filter.id) return Promise.resolve();
      filter = nextFilter;
      emit();
      return load();
    },
    canSelectPeer(peer) {
      return canSelectSharedFolderPeer(peer, !!chatlistInvite);
    },
    togglePeer(peerId) {
      const row = rows.find((candidate) => peerKey(candidate.peerId) === peerKey(peerId));
      if(!row?.canSelect) {
        return {changed: false, rejection: getSharedFolderPeerRejection(row?.peer)};
      }
      const selectedIndex = selectedPeerIds.findIndex((selectedPeerId) => peerKey(selectedPeerId) === peerKey(peerId));
      if(selectedIndex !== -1) {
        if(selectedPeerIds.length <= 1) return {changed: false, rejection: SharedFolderRejection.minimum};
        selectedPeerIds.splice(selectedIndex, 1);
      } else {
        selectedPeerIds.push(peerId);
      }
      rows = rows.map((candidate) => ({
        ...candidate,
        selected: selectedPeerIds.some((selectedPeerId) => peerKey(selectedPeerId) === peerKey(candidate.peerId))
      }));
      actionError = undefined;
      emit();
      return {changed: true};
    },
    async save() {
      if(!chatlistInvite || isSaving || !getSnapshot().isDirty) return undefined;
      setActionState(true, false, undefined);
      try {
        const nextInvite = await options.managers.filtersStorage.editExportedInvite(
          filter.id,
          chatlistInvite.url,
          selectedPeerIds.slice(),
          filter.title.text
        );
        chatlistInvite = nextInvite;
        options.onEdit?.(nextInvite);
        return nextInvite;
      } catch(error) {
        actionError = error;
        throw error;
      } finally {
        setActionState(false, false, actionError);
      }
    },
    async deleteInvite() {
      if(!chatlistInvite || isDeleting) return false;
      setActionState(false, true, undefined);
      try {
        await options.managers.filtersStorage.deleteExportedInvite(filter.id, chatlistInvite.url);
        options.onDelete?.();
        return true;
      } catch(error) {
        actionError = error;
        throw error;
      } finally {
        setActionState(false, false, actionError);
      }
    },
    isConfirmationNeeded() {
      return getSnapshot().isDirty;
    },
    dispose() {
      disposed = true;
      loadRevision++;
      listeners.clear();
    }
  };
}
