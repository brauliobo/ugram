var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import hasRights from '@appManagers/utils/chats/hasRights';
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
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    });
}
function samePeerIds(left, right) {
    return left.length === right.length && left.every((peerId) => right.some((otherPeerId) => peerKey(peerId) === peerKey(otherPeerId)));
}
function getIncludedPeerIds(filter) {
    return (filter.includePeerIds || []);
}
export function canSelectSharedFolderPeer(peer, hasInvite) {
    if (!peer || !hasInvite || peer._ === 'user')
        return false;
    return !!getPeerActiveUsernames(peer).length || hasRights(peer, 'invite_links');
}
export function createSharedFolderController(options) {
    const listeners = new Set();
    let disposed = false;
    let filter = options.payload.filter;
    let chatlistInvite = options.payload.chatlistInvite;
    let selectedPeerIds = uniquePeerIds((chatlistInvite === null || chatlistInvite === void 0 ? void 0 : chatlistInvite.peers.map(getPeerId)) || []);
    let isSaving = false;
    let isDeleting = false;
    const getSnapshot = () => ({
        filter,
        chatlistInvite,
        selectedPeerIds: [...selectedPeerIds],
        peerIdsToRender: uniquePeerIds(selectedPeerIds.concat(getIncludedPeerIds(filter))),
        titleText: filter.title.text,
        selectedCount: selectedPeerIds.length,
        isDirty: !!chatlistInvite && !samePeerIds(selectedPeerIds, chatlistInvite.peers.map(getPeerId)),
        isSaving,
        isDeleting
    });
    const emit = () => {
        if (disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const setBusy = (saving, deleting) => {
        isSaving = saving;
        isDeleting = deleting;
        emit();
    };
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        getPeer(peerId) {
            return __awaiter(this, void 0, void 0, function* () {
                return Promise.resolve(options.managers.appPeersManager.getPeer(peerId));
            });
        },
        updateFilter(nextFilter) {
            if (nextFilter.id !== filter.id)
                return;
            filter = nextFilter;
            emit();
        },
        canSelectPeer(peer) {
            return canSelectSharedFolderPeer(peer, !!chatlistInvite);
        },
        setSelection(peerIds) {
            const nextPeerIds = uniquePeerIds(peerIds);
            if (samePeerIds(selectedPeerIds, nextPeerIds))
                return;
            selectedPeerIds = nextPeerIds;
            emit();
        },
        save() {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                if (!chatlistInvite || isSaving || !getSnapshot().isDirty)
                    return undefined;
                setBusy(true, false);
                try {
                    const nextInvite = yield options.managers.filtersStorage.editExportedInvite(filter.id, chatlistInvite.url, [...selectedPeerIds], filter.title.text);
                    chatlistInvite = nextInvite;
                    (_a = options.onEdit) === null || _a === void 0 ? void 0 : _a.call(options, nextInvite);
                    return nextInvite;
                }
                finally {
                    setBusy(false, false);
                }
            });
        },
        deleteInvite() {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                if (!chatlistInvite || isDeleting)
                    return;
                setBusy(false, true);
                try {
                    yield options.managers.filtersStorage.deleteExportedInvite(filter.id, chatlistInvite.url);
                    (_a = options.onDelete) === null || _a === void 0 ? void 0 : _a.call(options);
                }
                finally {
                    setBusy(false, false);
                }
            });
        },
        isConfirmationNeeded() {
            return getSnapshot().isDirty;
        },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
