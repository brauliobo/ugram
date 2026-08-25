import ListenerSetter from '@helpers/listenerSetter';
import rootScope from '@lib/rootScope';
import { updateStarGift } from '@appManagers/utils/gifts/updateStarGift';
import { inputStarGiftEquals } from '@appManagers/utils/gifts/inputStarGiftEquals';
import setBooleanFlag from '@helpers/object/setBooleanFlag';
import { getCanManagePeerGifts } from '@components/stargifts/canManageGifts';
export const ALL_COLLECTIONS_ID = -1;

const FILTER_KEYS = ['sort', 'unlimited', 'limited', 'upgradable', 'unique', 'displayed', 'hidden', 'chosenCollection'];

function copyItems(items) {
    return items ? items.slice() : [];
}

function createSnapshot(state) {
    return {
        collections: state.collections ? state.collections.slice() : undefined,
        items: copyItems(state.items),
        loading: state.loading,
        loaded: state.loaded,
        error: state.error,
        canManageGifts: state.canManageGifts,
        chosenCollection: state.chosenCollection,
        sort: state.sort,
        unlimited: state.unlimited,
        limited: state.limited,
        upgradable: state.upgradable,
        unique: state.unique,
        displayed: state.displayed,
        hidden: state.hidden,
        hasCollections: !!state.collections?.length
    };
}

export function createProfileGiftsStore(props) {
    const state = Object.assign({
        collections: undefined,
        items: [],
        loading: false,
        loaded: false,
        error: undefined,
        canManageGifts: props.peerId === rootScope.myId,
        chosenCollection: ALL_COLLECTIONS_ID,
        sort: 'date',
        unlimited: true,
        limited: true,
        upgradable: true,
        unique: true,
        displayed: true,
        hidden: true
    }, props.initialFilters);
    const listeners = new Set();
    const listenerSetter = new ListenerSetter();
    const timers = new Set();
    let disposed = false;
    const store = {};
    FILTER_KEYS.forEach((key) => Object.defineProperty(store, key, {
        enumerable: true,
        get: () => state[key]
    }));
    Object.defineProperty(store, 'collections', {
        enumerable: true,
        get: () => state.collections
    });
    Object.defineProperty(store, 'items', {
        enumerable: true,
        get: () => state.items
    });
    Object.defineProperty(store, 'loading', {
        enumerable: true,
        get: () => state.loading
    });
    Object.defineProperty(store, 'loaded', {
        enumerable: true,
        get: () => state.loaded
    });
    Object.defineProperty(store, 'error', {
        enumerable: true,
        get: () => state.error
    });
    Object.defineProperty(store, 'canManageGifts', {
        enumerable: true,
        get: () => state.canManageGifts
    });
    Object.defineProperty(store, 'hasCollections', {
        enumerable: true,
        get: () => !!state.collections?.length
    });
    const publish = () => {
        if(disposed)
            return;
        const snapshot = createSnapshot(state);
        listeners.forEach((listener) => listener(snapshot));
    };
    const update = (patch) => {
        Object.assign(state, patch);
        publish();
    };
    const getSnapshot = () => createSnapshot(state);
    const subscribe = (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    };
    let currentOffset = '';
    let nextReqId = 0;
    let fetchedCanManageGifts = false;
    const fetchCanManageGifts = () => getCanManagePeerGifts(props.peerId);
    const collectionCache = new Map();
    async function loadNext(reload = false) {
        if(disposed || (!reload && (state.loading || state.loaded)))
            return;
        update({loading: true, error: undefined});
        const id = ++nextReqId;
        const collectionId = state.chosenCollection === ALL_COLLECTIONS_ID ? undefined : state.chosenCollection;
        try {
            const [res, canManageGifts] = await Promise.all([
                rootScope.managers.appGiftsManager.getProfileGifts({
                    peerId: props.peerId,
                    offset: currentOffset,
                    sort: state.sort,
                    unlimited: state.unlimited,
                    limited: state.limited,
                    upgradable: state.upgradable,
                    unique: state.unique,
                    displayed: state.displayed,
                    hidden: state.hidden,
                    withCollections: state.collections === undefined,
                    collectionId,
                    limit: 99
                }),
                fetchedCanManageGifts ? Promise.resolve(state.canManageGifts) : fetchCanManageGifts()
            ]);
            if(disposed || id !== nextReqId)
                return;
            currentOffset = res.next || '';
            if(!fetchedCanManageGifts) {
                fetchedCanManageGifts = true;
                state.canManageGifts = canManageGifts;
            }
            state.items = reload ? copyItems(res.gifts) : state.items.concat(res.gifts || []);
            state.loaded = !res.next;
            state.loading = false;
            state.error = undefined;
            if(res.collections)
                state.collections = res.collections;
            publish();
            if(collectionId === undefined && state.unlimited && state.limited && state.upgradable && state.unique && state.displayed && state.hidden)
                props.onCountChange?.(res.count);
        } catch(error) {
            if(disposed || id !== nextReqId)
                return;
            update({loading: false, error});
        }
    }
    function reload(background = false) {
        if(disposed)
            return;
        currentOffset = '';
        fetchedCanManageGifts = false;
        update({loading: false, loaded: false, error: undefined, items: background ? state.items : []});
        void loadNext(true);
    }
    const actions = {
        loadNext,
        setFilters: (filters) => {
            const onlyCollectionChange = Object.keys(filters).length === 1 && filters.chosenCollection !== undefined;
            const switchingCollection = onlyCollectionChange && filters.chosenCollection !== state.chosenCollection;
            if (!onlyCollectionChange) {
                collectionCache.clear();
            }
            if (switchingCollection) {
                collectionCache.set(state.chosenCollection, {
                    items: copyItems(state.items),
                    offset: currentOffset,
                    loaded: state.loaded
                });
            }
            update(filters);
            if (switchingCollection) {
                const cached = collectionCache.get(state.chosenCollection);
                if (cached) {
                    currentOffset = cached.offset;
                    update({items: copyItems(cached.items), loaded: cached.loaded, loading: false, error: undefined});
                    return;
                }
            }
            reload();
        },
        createCollection: async(title, peerId = props.peerId) => {
            const collection = await rootScope.managers.apiManager.invokeApi('payments.createStarGiftCollection', {
                title,
                peer: await rootScope.managers.appPeersManager.getInputPeerById(peerId),
                stargift: []
            });
            actions.updateCollection(collection);
            return collection;
        },
        renameCollection: async(collection, title, peerId = props.peerId) => {
            const next = await rootScope.managers.appGiftsManager.updateCollection({
                peerId,
                collectionId: collection.collection_id,
                title
            });
            actions.updateCollection(next, {switch: false, reload: false});
            return next;
        },
        addGiftsToCollection: async(collectionId, peerId, add, remove) => {
            const collection = await rootScope.managers.appGiftsManager.updateCollection({
                peerId,
                collectionId,
                add,
                delete: remove
            });
            actions.updateCollection(collection);
            return collection;
        },
        deleteCollection: async(collectionId, peerId = props.peerId) => {
            await rootScope.managers.apiManager.invokeApi('payments.deleteStarGiftCollection', {
                collection_id: collectionId,
                peer: await rootScope.managers.appPeersManager.getInputPeerById(peerId)
            });
            collectionCache.delete(collectionId);
            const deletingChosenCollection = state.chosenCollection === collectionId;
            state.collections = (state.collections || []).filter((it) => it.collection_id !== collectionId);
            if(deletingChosenCollection)
                state.chosenCollection = ALL_COLLECTIONS_ID;
            publish();
            if(deletingChosenCollection)
                reload();
        },
        updateCollection: (collection, options) => {
            collectionCache.delete(collection.collection_id);
            const needSwitch = options?.switch ?? true;
            let needReload = options?.reload ?? needSwitch;
            const newArray = (state.collections || []).slice();
            const idx = newArray.findIndex((it) => it.collection_id === collection.collection_id);
            if(idx !== -1)
                newArray[idx] = collection;
            else
                newArray.push(collection);
            state.collections = newArray;
            if(needSwitch) {
                state.chosenCollection = collection.collection_id;
                needReload = true;
            }
            publish();
            if(needReload)
                reload();
        },
        handleSwipe: (xDiff, setCollectionOverride) => {
            if(!store.hasCollections)
                return false;
            const direction = xDiff > 0 ? 1 : -1;
            const collections = state.collections;
            const currentIndex = state.chosenCollection === ALL_COLLECTIONS_ID ? -1 : collections.findIndex((it) => it.collection_id === state.chosenCollection);
            const newIndex = currentIndex + direction;
            if(newIndex < -1 || newIndex >= collections.length)
                return false;
            const newCollectionId = newIndex === -1 ? ALL_COLLECTIONS_ID : collections[newIndex].collection_id;
            if(setCollectionOverride)
                setCollectionOverride(newCollectionId);
            else
                actions.setFilters({chosenCollection: newCollectionId});
            return true;
        },
        getCollectionLink: async(collectionId, peerId = props.peerId) => {
            const username = await rootScope.managers.appPeersManager.getPeerUsername(peerId);
            return username ? `https://t.me/${username}/c/${collectionId}` : undefined;
        },
        sendGiftLink: async(chosen, slug) => {
            await rootScope.managers.appMessagesManager.sendText({
                peerId: chosen.peerId,
                threadId: chosen.threadId,
                replyToMonoforumPeerId: chosen.monoforumThreadId,
                text: `https://t.me/nft/${slug}`
            });
        },
        togglePinnedGift: (input, peerId = props.peerId) => rootScope.managers.appGiftsManager.togglePinnedGift(input, peerId),
        updateGiftCollection: (options) => rootScope.managers.appGiftsManager.updateCollection(options),
        toggleGiftHidden: (input, hidden) => rootScope.managers.appGiftsManager.toggleGiftHidden(input, hidden),
        setEmojiStatus: async(peerId, emojiStatus) => {
            if(peerId === rootScope.myId)
                return rootScope.managers.appUsersManager.updateEmojiStatus(emojiStatus);
            const updates = await rootScope.managers.apiManager.invokeApiSingleProcess({
                method: 'channels.updateEmojiStatus',
                params: {
                    channel: await rootScope.managers.appChatsManager.getChannelInput(peerId.toChatId()),
                    emoji_status: emojiStatus
                }
            });
            rootScope.managers.apiUpdatesManager.processUpdateMessage(updates);
        }
    };
    listenerSetter.add(rootScope)('star_gift_update', (event) => {
        collectionCache.clear();
        const idx = state.items.findIndex((it) => inputStarGiftEquals(it, event.input));
        if(idx !== -1) {
            const newList = state.items.slice();
            const newItem = {...newList[idx]};
            newList[idx] = newItem;
            updateStarGift(newItem, event);
            state.items = newList;
            publish();
        }
    });
    listenerSetter.add(rootScope)('pinned_stargifts', (event) => {
        if(event.peerId !== props.peerId)
            return;
        collectionCache.clear();
        const items = state.items.slice();
        for(let i = 0; i < items.length; i++) {
            const item = items[i];
            const shouldBePinned = event.gifts.some((it) => inputStarGiftEquals(item, it));
            const wasPinned = !!item.saved?.pFlags?.pinned_to_top;
            if(shouldBePinned !== wasPinned) {
                items[i] = {...item, saved: {...item.saved, pFlags: {...item.saved?.pFlags}}};
                setBooleanFlag(items[i].saved.pFlags, 'pinned_to_top', shouldBePinned);
            }
        }
        items.sort((a, b) => {
            const pinnedA = !!a.saved?.pFlags?.pinned_to_top;
            const pinnedB = !!b.saved?.pFlags?.pinned_to_top;
            if(pinnedA !== pinnedB)
                return pinnedA ? -1 : 1;
            if(pinnedA && pinnedB) {
                const idxA = event.gifts.findIndex((it) => inputStarGiftEquals(a, it));
                const idxB = event.gifts.findIndex((it) => inputStarGiftEquals(b, it));
                return idxA - idxB;
            }
            return (b.saved?.date || 0) - (a.saved?.date || 0);
        });
        state.items = items;
        publish();
    });
    listenerSetter.add(rootScope)('star_gift_list_update', ({peerId}) => {
        if(peerId !== props.peerId)
            return;
        collectionCache.clear();
        const timer = setTimeout(() => {
            timers.delete(timer);
            if(disposed)
                return;
            currentOffset = '';
            void loadNext(true);
        }, 500);
        timers.add(timer);
    });
    const destroy = () => {
        if(disposed)
            return;
        disposed = true;
        nextReqId++;
        timers.forEach((timer) => clearTimeout(timer));
        timers.clear();
        listenerSetter.removeAll();
        listeners.clear();
    };
    return {peerId: props.peerId, scrollParent: props.scrollParent, store, actions, subscribe, getSnapshot, destroy};
}
