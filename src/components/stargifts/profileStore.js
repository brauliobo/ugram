import requireDelivery from '@helpers/requireDelivery';
import ListenerSetter from '@helpers/listenerSetter';
import { getCanManagePeerGifts } from '@components/stargifts/canManageGifts';
import backend, {BACKEND_EVENTS} from '@backend';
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
        notifications: state.notifications,
        saving: state.saving,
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
        canManageGifts: props.peerId === backend.session.peekMyId(),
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
                backend.payments.getProfileGifts({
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
            state.notifications = res.notifications;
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
        async setNotifications(enabled) {
            if(state.saving) return;
            update({saving: true});
            try {
                await backend.payments.setGiftNotifications(props.peerId, enabled);
                update({notifications: enabled});
            } finally {
                update({saving: false});
            }
        },
        async moveCollection(id, direction) {
            if(state.saving) return;
            const collections = state.collections.slice();
            const index = collections.findIndex((it) => backend.model.gift.collectionId(it) === id);
            const next = index + direction;
            [collections[index], collections[next]] = [collections[next], collections[index]];
            update({saving: true});
            try {
                await backend.payments.reorderGiftCollections(props.peerId, collections.map(backend.model.gift.collectionId));
                update({collections});
            } finally {
                update({saving: false});
            }
        },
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
            const collection = await backend.payments.createCollection({
                peerId,
                title,
                stargift: []
            });
            actions.updateCollection(collection);
            return collection;
        },
        renameCollection: async(collection, title, peerId = props.peerId) => {
            const next = await backend.payments.updateCollection({
                peerId,
                collectionId: backend.model.gift.collectionId(collection),
                title
            });
            actions.updateCollection(next, {switch: false, reload: false});
            return next;
        },
        addGiftsToCollection: async(collectionId, peerId, add, remove) => {
            const collection = await backend.payments.updateCollection({
                peerId,
                collectionId,
                add,
                delete: remove
            });
            actions.updateCollection(collection);
            return collection;
        },
        deleteCollection: async(collectionId, peerId = props.peerId) => {
            await backend.payments.deleteCollection({
                peerId,
                collectionId
            });
            collectionCache.delete(collectionId);
            const deletingChosenCollection = state.chosenCollection === collectionId;
            state.collections = (state.collections || []).filter((it) => backend.model.gift.collectionId(it) !== collectionId);
            if(deletingChosenCollection)
                state.chosenCollection = ALL_COLLECTIONS_ID;
            publish();
            if(deletingChosenCollection)
                reload();
        },
        updateCollection: (collection, options) => {
            const collectionId = backend.model.gift.collectionId(collection);
            collectionCache.delete(collectionId);
            const needSwitch = options?.switch ?? true;
            let needReload = options?.reload ?? needSwitch;
            const newArray = (state.collections || []).slice();
            const idx = newArray.findIndex((it) => backend.model.gift.collectionId(it) === collectionId);
            if(idx !== -1)
                newArray[idx] = collection;
            else
                newArray.push(collection);
            state.collections = newArray;
            if(needSwitch) {
                state.chosenCollection = collectionId;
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
            const currentIndex = state.chosenCollection === ALL_COLLECTIONS_ID ? -1 : collections.findIndex((it) => backend.model.gift.collectionId(it) === state.chosenCollection);
            const newIndex = currentIndex + direction;
            if(newIndex < -1 || newIndex >= collections.length)
                return false;
            const newCollectionId = newIndex === -1 ? ALL_COLLECTIONS_ID : backend.model.gift.collectionId(collections[newIndex]);
            if(setCollectionOverride)
                setCollectionOverride(newCollectionId);
            else
                actions.setFilters({chosenCollection: newCollectionId});
            return true;
        },
        getCollectionLink: async(collectionId, peerId = props.peerId) => {
            const username = backend.model.peer.activeUsernames(await backend.peers.get(peerId))[0] || '';
            return username ? `https://t.me/${username}/c/${collectionId}` : undefined;
        },
        sendGiftLink: async(chosen, slug) => {
            await requireDelivery(backend.messages.sendText({
                peerId: chosen.peerId,
                threadId: chosen.threadId,
                replyToMonoforumPeerId: chosen.monoforumThreadId,
                text: `https://t.me/nft/${slug}`
            }));
        },
        togglePinnedGift: (input, peerId = props.peerId) => backend.payments.togglePinnedGift(input, peerId),
        updateGiftCollection: (options) => backend.payments.updateCollection(options),
        toggleGiftHidden: (input, hidden) => backend.payments.toggleGiftHidden(input, hidden),
        setEmojiStatus: async(peerId, emojiStatus) => {
            return backend.profile.setEmojiStatus(
                peerId === backend.session.peekMyId() ? {emojiStatus} : {peerId, emojiStatus}
            );
        }
    };
    listenerSetter.own(backend.events.on(BACKEND_EVENTS.STAR_GIFT_UPDATE, (event) => {
        collectionCache.clear();
        const idx = state.items.findIndex((it) => backend.model.gift.equalsInput(it, event.input));
        if(idx !== -1) {
            const newList = state.items.slice();
            const newItem = {...newList[idx]};
            newList[idx] = newItem;
            backend.model.gift.applyUpdate(newItem, event);
            state.items = newList;
            publish();
        }
    }));
    listenerSetter.own(backend.events.on(BACKEND_EVENTS.PINNED_STARGIFTS, (event) => {
        if(event.peerId !== props.peerId)
            return;
        collectionCache.clear();
        const items = state.items.slice();
        for(let i = 0; i < items.length; i++) {
            const item = items[i];
            const shouldBePinned = event.gifts.some((it) => backend.model.gift.equalsInput(item, it));
            const wasPinned = backend.model.gift.isSavedPinnedToTop(item.saved);
            if(shouldBePinned !== wasPinned) {
                items[i] = backend.model.gift.withSavedPinned(item, shouldBePinned);
            }
        }
        items.sort((a, b) => {
            const pinnedA = backend.model.gift.isSavedPinnedToTop(a.saved);
            const pinnedB = backend.model.gift.isSavedPinnedToTop(b.saved);
            if(pinnedA !== pinnedB)
                return pinnedA ? -1 : 1;
            if(pinnedA && pinnedB) {
                const idxA = event.gifts.findIndex((it) => backend.model.gift.equalsInput(a, it));
                const idxB = event.gifts.findIndex((it) => backend.model.gift.equalsInput(b, it));
                return idxA - idxB;
            }
            return (b.saved?.date || 0) - (a.saved?.date || 0);
        });
        state.items = items;
        publish();
    }));
    listenerSetter.own(backend.events.on(BACKEND_EVENTS.STAR_GIFT_LIST_UPDATE, ({peerId}) => {
        if(peerId !== props.peerId)
            return;
        collectionCache.clear();
        reload(true);
    }));
    const destroy = () => {
        if(disposed)
            return;
        disposed = true;
        nextReqId++;
        listenerSetter.removeAll();
        listeners.clear();
    };
    return {peerId: props.peerId, scrollParent: props.scrollParent, store, actions, subscribe, getSnapshot, destroy};
}
