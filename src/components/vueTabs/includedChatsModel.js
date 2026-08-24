var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import copy from '@helpers/object/copy';
const INCLUDED_CATEGORIES = [
    { key: 'contacts', ico: 'newprivate', icoFilled: 'newprivate_filled', text: 'ChatList.Filter.Contacts' },
    { key: 'non_contacts', ico: 'noncontacts', text: 'ChatList.Filter.NonContacts' },
    { key: 'groups', ico: 'group', icoFilled: 'group_filled', text: 'ChatList.Filter.Groups' },
    { key: 'broadcasts', ico: 'newchannel', icoFilled: 'channel_filled', text: 'ChatList.Filter.Channels' },
    { key: 'bots', ico: 'bots', icoFilled: 'bot_filled', text: 'ChatList.Filter.Bots' }
];
const EXCLUDED_CATEGORIES = [
    { key: 'exclude_muted', ico: 'mute', text: 'ChatList.Filter.MutedChats' },
    { key: 'exclude_archived', ico: 'archive', icoFilled: 'archive_filled', text: 'ChatList.Filter.Archive' },
    { key: 'exclude_read', ico: 'readchats', text: 'ChatList.Filter.ReadChats' }
];
export function getIncludedChatsCategories(type) {
    return (type === 'included' ? INCLUDED_CATEGORIES : EXCLUDED_CATEGORIES).slice();
}
function isNumericPeerKey(key) {
    return typeof key === 'number' || (typeof key === 'string' && /^-?\d+$/.test(key));
}
function toPeerId(key) {
    return typeof key === 'number' ? key : Number(key);
}
function normalizeSelectionKey(key) {
    return isNumericPeerKey(key) ? toPeerId(key) : key;
}
function getPeerIds(filter, type) {
    const key = type === 'included' ? 'includePeerIds' : 'excludePeerIds';
    return (filter[key] || []).slice();
}
function getInitialSelection(filter, type) {
    const selected = new Set(getPeerIds(filter, type));
    const categories = getIncludedChatsCategories(type);
    categories.forEach(({ key }) => {
        var _a;
        if ((_a = filter.pFlags) === null || _a === void 0 ? void 0 : _a[key])
            selected.add(key);
    });
    return selected;
}
export function createIncludedChatsController(options) {
    var _a;
    const listeners = new Set();
    const draft = copy(options.filter);
    const initialPeerIds = new Set(getPeerIds(draft, options.type));
    let selected = getInitialSelection(draft, options.type);
    let limit = (_a = options.limit) !== null && _a !== void 0 ? _a : Number.MAX_SAFE_INTEGER;
    const getSnapshot = () => {
        const selectedArray = [...selected];
        return {
            selected: selectedArray,
            peerIds: selectedArray.filter(isNumericPeerKey).map(toPeerId),
            categoryKeys: selectedArray.filter((key) => !isNumericPeerKey(key))
        };
    };
    const emit = () => {
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const peerCount = () => [...selected].filter(isNumericPeerKey).length;
    const canSelect = (key) => {
        const normalizedKey = normalizeSelectionKey(key);
        if (!isNumericPeerKey(normalizedKey) || selected.has(normalizedKey) || initialPeerIds.has(toPeerId(normalizedKey))) {
            return true;
        }
        return peerCount() < limit;
    };
    const toggle = (key) => {
        var _a;
        const normalizedKey = normalizeSelectionKey(key);
        if (selected.has(normalizedKey)) {
            selected.delete(normalizedKey);
            emit();
            return true;
        }
        if (!canSelect(normalizedKey)) {
            (_a = options.onLimitReached) === null || _a === void 0 ? void 0 : _a.call(options);
            return false;
        }
        selected.add(normalizedKey);
        emit();
        return true;
    };
    const setPeerSelection = (peerIds) => {
        const categories = [...selected].filter((key) => !isNumericPeerKey(key));
        selected = new Set([...categories, ...peerIds.map(normalizeSelectionKey)]);
        emit();
    };
    const save = () => __awaiter(this, void 0, void 0, function* () {
        const snapshot = getSnapshot();
        const peerIds = snapshot.peerIds;
        const pFlags = draft.pFlags || (draft.pFlags = {});
        const isExcluded = options.type === 'excluded';
        Object.keys(pFlags).forEach((key) => {
            const shouldDelete = isExcluded ? key.startsWith('exclude_') : !key.startsWith('exclude_');
            if (shouldDelete)
                delete pFlags[key];
        });
        snapshot.categoryKeys.forEach((key) => {
            pFlags[key] = true;
        });
        const keepPeer = isExcluded ? (peerId) => !peerIds.includes(peerId) : (peerId) => peerIds.includes(peerId);
        if (draft.pinnedPeerIds && draft.pinned_peers) {
            for (let i = draft.pinnedPeerIds.length - 1; i >= 0; i--) {
                if (!keepPeer(draft.pinnedPeerIds[i])) {
                    draft.pinnedPeerIds.splice(i, 1);
                    draft.pinned_peers.splice(i, 1);
                }
            }
        }
        const otherPeerIds = isExcluded ? draft.includePeerIds : draft.excludePeerIds;
        const otherPeers = isExcluded ? draft.include_peers : draft.exclude_peers;
        if (otherPeerIds && otherPeers) {
            for (let i = otherPeerIds.length - 1; i >= 0; i--) {
                if (peerIds.includes(otherPeerIds[i])) {
                    otherPeerIds.splice(i, 1);
                    otherPeers.splice(i, 1);
                }
            }
        }
        const peerIdsKey = isExcluded ? 'excludePeerIds' : 'includePeerIds';
        const peersKey = isExcluded ? 'exclude_peers' : 'include_peers';
        draft[peerIdsKey] = peerIds;
        draft[peersKey] = yield Promise.all(peerIds.map((peerId) => options.getInputPeerById(peerId)));
        options.onSetFilter(draft);
        return draft;
    });
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        setLimit(nextLimit) {
            limit = nextLimit;
        },
        canSelect,
        toggle,
        setPeerSelection,
        save,
        dispose() {
            listeners.clear();
        }
    };
}
