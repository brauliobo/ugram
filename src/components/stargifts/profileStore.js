var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createStore, unwrap } from 'solid-js/store';
import { batch, onMount } from 'solid-js';
import rootScope from '@lib/rootScope';
import createListenerSetter from '@helpers/solid/createListenerSetter';
import { updateStarGift } from '@appManagers/utils/gifts/updateStarGift';
import { inputStarGiftEquals } from '@appManagers/utils/gifts/inputStarGiftEquals';
import untrackActions from '@helpers/solid/untrackActions';
import setBooleanFlag from '@helpers/object/setBooleanFlag';
import { getCanManagePeerGifts } from '@components/stargifts/canManageGifts';
export const ALL_COLLECTIONS_ID = -1;
export function createProfileGiftsStore(props) {
    const initialState = Object.assign(Object.assign({ collections: undefined, items: [], loading: false, loaded: false, canManageGifts: props.peerId === rootScope.myId, chosenCollection: ALL_COLLECTIONS_ID, sort: 'date', unlimited: true, limited: true, upgradable: true, unique: true, displayed: true, hidden: true }, props.initialFilters), { get hasCollections() {
            return store.collections !== undefined && store.collections.length > 0;
        } });
    const [store, setStore] = createStore(initialState);
    let currentOffset = '';
    let nextReqId = 0;
    let fetchedCanManageGifts = false;
    const fetchCanManageGifts = () => getCanManagePeerGifts(props.peerId);
    const collectionCache = new Map();
    function loadNext() {
        return __awaiter(this, arguments, void 0, function* (reload = false) {
            var _a;
            if (!reload && (store.loading || store.loaded))
                return;
            setStore('loading', true);
            const id = ++nextReqId;
            const collectionId = store.chosenCollection === ALL_COLLECTIONS_ID ? undefined : store.chosenCollection;
            const [res, canManageGifts] = yield Promise.all([
                rootScope.managers.appGiftsManager.getProfileGifts({
                    peerId: props.peerId,
                    offset: currentOffset,
                    sort: store.sort,
                    unlimited: store.unlimited,
                    limited: store.limited,
                    upgradable: store.upgradable,
                    unique: store.unique,
                    displayed: store.displayed,
                    hidden: store.hidden,
                    withCollections: store.collections === undefined,
                    collectionId,
                    limit: 99 // divisible by 3 to avoid grid jumping
                }),
                fetchedCanManageGifts ? Promise.resolve(store.canManageGifts) : fetchCanManageGifts()
            ]);
            if (id !== nextReqId)
                return;
            currentOffset = res.next;
            batch(() => {
                if (!fetchedCanManageGifts) {
                    fetchedCanManageGifts = true;
                    setStore('canManageGifts', canManageGifts);
                }
                setStore('items', reload ? res.gifts : store.items.concat(res.gifts));
                setStore('loaded', !res.next);
                setStore('loading', false);
                if (res.collections) {
                    setStore('collections', res.collections);
                }
            });
            if (collectionId === undefined &&
                store.unlimited &&
                store.limited &&
                store.upgradable &&
                store.unique &&
                store.displayed &&
                store.hidden) {
                (_a = props.onCountChange) === null || _a === void 0 ? void 0 : _a.call(props, res.count);
            }
        });
    }
    function reload(background = false) {
        currentOffset = '';
        fetchedCanManageGifts = false;
        batch(() => {
            setStore('loading', true);
            setStore('loaded', false);
            if (!background) {
                setStore('items', []);
            }
        });
        loadNext(true);
    }
    const actions = {
        loadNext,
        setFilters: (filters) => {
            const onlyCollectionChange = Object.keys(filters).length === 1 && filters.chosenCollection !== undefined;
            const switchingCollection = onlyCollectionChange && filters.chosenCollection !== store.chosenCollection;
            if (!onlyCollectionChange) {
                collectionCache.clear();
            }
            if (switchingCollection) {
                // save current collection state
                collectionCache.set(store.chosenCollection, {
                    items: unwrap(store.items),
                    offset: currentOffset,
                    loaded: store.loaded
                });
            }
            setStore(filters);
            if (switchingCollection) {
                const cached = collectionCache.get(store.chosenCollection);
                if (cached) {
                    currentOffset = cached.offset;
                    batch(() => {
                        setStore('items', cached.items);
                        setStore('loaded', cached.loaded);
                        setStore('loading', false);
                    });
                    return;
                }
            }
            reload();
        },
        deleteCollection: (collectionId) => {
            collectionCache.delete(collectionId);
            const deletingChosenCollection = store.chosenCollection === collectionId;
            batch(() => {
                if (deletingChosenCollection) {
                    setStore('chosenCollection', ALL_COLLECTIONS_ID);
                }
                setStore('collections', store.collections.filter((it) => it.collection_id !== collectionId));
            });
            if (deletingChosenCollection) {
                reload();
            }
        },
        updateCollection: (collection, options) => {
            var _a, _b;
            collectionCache.delete(collection.collection_id);
            const needSwitch = (_a = options === null || options === void 0 ? void 0 : options.switch) !== null && _a !== void 0 ? _a : true;
            let needReload = (_b = options === null || options === void 0 ? void 0 : options.reload) !== null && _b !== void 0 ? _b : needSwitch;
            batch(() => {
                const newArray = store.collections.slice();
                const idx = newArray.findIndex((it) => it.collection_id === collection.collection_id);
                if (idx !== -1) {
                    newArray[idx] = collection;
                }
                else {
                    newArray.push(collection);
                }
                setStore('collections', newArray);
                if (needSwitch) {
                    setStore('chosenCollection', collection.collection_id);
                    needReload = true;
                }
            });
            if (needReload) {
                reload();
            }
        },
        handleSwipe: (xDiff, setCollectionOverride) => {
            if (!store.hasCollections)
                return false;
            const direction = xDiff > 0 ? 1 : -1;
            const collections$ = store.collections;
            const chosenCollection$ = store.chosenCollection;
            const currentIndex = chosenCollection$ === ALL_COLLECTIONS_ID ? -1 :
                collections$.findIndex((it) => it.collection_id === chosenCollection$);
            const newIndex = currentIndex + direction;
            if (newIndex < -1 || newIndex >= collections$.length)
                return false;
            const newCollectionId = newIndex === -1 ? ALL_COLLECTIONS_ID : collections$[newIndex].collection_id;
            if (setCollectionOverride) {
                setCollectionOverride(newCollectionId);
            }
            else {
                actions.setFilters({ chosenCollection: newCollectionId });
            }
            return true;
        }
    };
    untrackActions(actions);
    const listenerSetter = createListenerSetter();
    onMount(() => {
        listenerSetter.add(rootScope)('star_gift_update', (event) => {
            collectionCache.clear();
            const items = unwrap(store.items);
            const idx = items.findIndex((it) => inputStarGiftEquals(it, event.input));
            if (idx !== -1) {
                const newList = items.slice();
                // create a new object to force re-render
                const newItem = Object.assign({}, newList[idx]);
                newList[idx] = newItem;
                updateStarGift(newItem, event);
                setStore('items', newList);
            }
        });
        listenerSetter.add(rootScope)('pinned_stargifts', (event) => {
            if (event.peerId !== props.peerId)
                return;
            collectionCache.clear();
            const items = unwrap(store.items).slice();
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const shouldBePinned = event.gifts.some((it) => inputStarGiftEquals(item, it));
                const wasPinned = !!item.saved.pFlags.pinned_to_top;
                if (shouldBePinned !== wasPinned) {
                    items[i] = Object.assign({}, item); // force re-render
                    setBooleanFlag(items[i].saved.pFlags, 'pinned_to_top', shouldBePinned);
                }
            }
            items.sort((a, b) => {
                if (a.saved.pFlags.pinned_to_top && !b.saved.pFlags.pinned_to_top)
                    return -1;
                if (!a.saved.pFlags.pinned_to_top && b.saved.pFlags.pinned_to_top)
                    return 1;
                if (a.saved.pFlags.pinned_to_top && b.saved.pFlags.pinned_to_top) {
                    const idxA = event.gifts.findIndex((it) => inputStarGiftEquals(a, it));
                    const idxB = event.gifts.findIndex((it) => inputStarGiftEquals(b, it));
                    return idxA - idxB;
                }
                ;
                return b.saved.date - a.saved.date;
            });
            setStore('items', items);
        });
        listenerSetter.add(rootScope)('star_gift_list_update', ({ peerId }) => {
            if (peerId !== props.peerId)
                return;
            collectionCache.clear();
            // refetch list. wait a bit so that the server can process it.
            setTimeout(() => {
                currentOffset = '';
                loadNext(true);
            }, 500);
        });
    });
    return [store, actions];
}
