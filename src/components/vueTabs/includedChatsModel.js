import copy from '@helpers/object/copy';
import backend from '@backend';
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
    categories.forEach(({key}) => {
        if(backend.model.dialog.hasFolderFlag(filter, key))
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
    const save = async() => {
        const snapshot = getSnapshot();
        const peerIds = snapshot.peerIds;
        const isExcluded = options.type === 'excluded';
        const nextDraft = backend.model.dialog.applyFolderCategoryFlags(draft, {
            isExcluded,
            categoryKeys: snapshot.categoryKeys
        });
        Object.assign(draft, nextDraft);
        const folderPeers = backend.model.dialog.folderPeers(draft);
        const keepPeer = isExcluded ? (peerId) => !peerIds.includes(peerId) : (peerId) => peerIds.includes(peerId);
        let pinned = folderPeers?.pinned ? [...folderPeers.pinned] : undefined;
        if (draft.pinnedPeerIds && pinned) {
            for (let i = draft.pinnedPeerIds.length - 1; i >= 0; i--) {
                if (!keepPeer(draft.pinnedPeerIds[i])) {
                    draft.pinnedPeerIds.splice(i, 1);
                    pinned.splice(i, 1);
                }
            }
        }
        const otherPeerIds = isExcluded ? draft.includePeerIds : draft.excludePeerIds;
        let otherPeers = isExcluded ? folderPeers?.included : folderPeers?.excluded;
        otherPeers = otherPeers ? [...otherPeers] : undefined;
        if (otherPeerIds && otherPeers) {
            for (let i = otherPeerIds.length - 1; i >= 0; i--) {
                if (peerIds.includes(otherPeerIds[i])) {
                    otherPeerIds.splice(i, 1);
                    otherPeers.splice(i, 1);
                }
            }
        }
        const peerIdsKey = isExcluded ? 'excludePeerIds' : 'includePeerIds';
        draft[peerIdsKey] = peerIds;
        const nextPeers = await Promise.all(peerIds.map((peerId) => options.getInputPeerById(peerId)));
        Object.assign(draft, backend.model.dialog.withFolderPeers(draft, {
            pinned: pinned ?? [],
            included: isExcluded ? (otherPeers ?? []) : nextPeers,
            excluded: isExcluded ? nextPeers : (otherPeers ?? [])
        }));
        options.onSetFilter(draft);
        return draft;
    };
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
