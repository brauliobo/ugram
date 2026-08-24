var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import forEachReverse from '@helpers/array/forEachReverse';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import toArray from '@helpers/array/toArray';
import assumeType from '@helpers/assumeType';
import callbackify from '@helpers/callbackify';
import deferredPromise from '@helpers/cancellablePromise';
import makeError from '@helpers/makeError';
import deepEqual from '@helpers/object/deepEqual';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import pause from '@helpers/schedulers/pause';
import tsNow from '@helpers/tsNow';
import { SERVICE_PEER_ID, TEST_NO_STORIES } from '@appManagers/constants';
import { AppManager } from '@appManagers/manager';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import StoriesCacheType from '@appManagers/utils/stories/cacheType';
import insertStory from '@appManagers/utils/stories/insertStory';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
const TEST_SKIPPED = false;
const TEST_READ = false;
const TEST_EXPIRING = 0;
export default class AppStoriesManager extends AppManager {
    constructor() {
        super(...arguments);
        this.clear = (init) => {
            this.cache = {};
            this.lists = {
                stories: [],
                archive: []
            };
            this.expiring = [];
        };
        this.setChangelogPeerIdFromAppConfig = (appConfig) => {
            const userId = appConfig.stories_changelog_user_id;
            return this.changelogPeerId = userId ? userId.toPeerId(false) : SERVICE_PEER_ID;
        };
        this.onUpdateStory = (update) => {
            const peerId = this.appPeersManager.getPeerId(update.peer);
            const cache = this.getPeerStoriesCache(peerId);
            let { story } = update;
            if (story._ === 'storyItemDeleted') {
                this.handleDeletedStory(cache, story.id);
                return;
            }
            if (cache.maxReadId === undefined) {
                Promise.resolve(this.getPeerStories(peerId)).then((userStories) => {
                    this.rootScope.dispatchEvent('stories_stories', userStories);
                    // * the peer's stories weren't cached yet (e.g. their very first story), so the
                    // * normal path below was skipped — notify now that maxReadId is known. The guard
                    // * inside notifyAboutStory drops it if it turns out to be already read.
                    if (story._ === 'storyItem' &&
                        !this.isStoryExpired(story) &&
                        this.getCacheTypeForPeerId(peerId)) {
                        this.notifyAboutStory(peerId, story, cache.maxReadId);
                    }
                });
                return;
            }
            const cacheType = this.isStoryExpired(story) ? undefined : this.getCacheTypeForPeerId(peerId);
            const hadStoryBefore = cache.storiesMap.has(story.id);
            story = this.saveStoryItems([update.story], cache, cacheType, true)[0];
            if (!hadStoryBefore && cacheType) {
                this.rootScope.dispatchEvent('story_new', { peerId, story, cacheType, maxReadId: cache.maxReadId });
                this.notifyAboutStory(peerId, story, cache.maxReadId);
            }
        };
        this.onUpdateNewStoryReaction = (update) => {
            this.notifyAboutStoryReaction(update);
        };
        this.onUpdateReadStories = (update) => {
            const peerId = this.appPeersManager.getPeerId(update.peer);
            const cache = this.getPeerStoriesCache(peerId);
            cache.maxReadId = update.max_id;
            this.updateListCachePosition(cache);
            this.rootScope.dispatchEvent('stories_read', { peerId, maxReadId: cache.maxReadId });
        };
        this.onUpdateStoriesStealthMode = (update) => {
            const hadBefore = this.stealthMode !== undefined;
            this.stealthMode = update.stealth_mode;
            if (hadBefore) {
                this.rootScope.dispatchEvent('stories_stealth_mode', update.stealth_mode);
            }
        };
    }
    after() {
        this.clear(true);
        this.changelogPeerId = SERVICE_PEER_ID;
        if (TEST_NO_STORIES) {
            return;
        }
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateStory: this.onUpdateStory,
            updateReadStories: this.onUpdateReadStories,
            updateStoriesStealthMode: this.onUpdateStoriesStealthMode,
            updateNewStoryReaction: this.onUpdateNewStoryReaction
        });
        this.rootScope.addEventListener('app_config', this.setChangelogPeerIdFromAppConfig);
        this.rootScope.addEventListener('contacts_update', (userId) => {
            this.onSubscriptionUpdate(userId.toPeerId(false));
        });
        this.rootScope.addEventListener('chat_participation', ({ chatId }) => {
            this.onSubscriptionUpdate(chatId.toPeerId(true));
        });
        this.rootScope.addEventListener('peer_stories_hidden', ({ peerId }) => {
            const cache = this.getPeerStoriesCache(peerId, false);
            if (!cache) {
                return;
            }
            this.updateListCachePosition(cache);
            this.rootScope.dispatchEvent('stories_stories', this.convertPeerStoriesCache(cache));
            // move stories from cache to archive
            // const arrays = [cache[StoriesCacheType.Stories], cache[StoriesCacheType.Archive]];
            // if(!hidden) {
            //   arrays.reverse();
            // }
            // const [from, to] = arrays;
            // const stories = from.splice(0, from.length);
            // to.push(...stories);
        });
        this.rootScope.addEventListener('user_auth', () => {
            setTimeout(() => {
                this.getAllStories(false, undefined, true);
            }, 2e3);
        });
        setInterval(() => this.checkExpired(), 5e3);
    }
    onSubscriptionUpdate(peerId) {
        const peer = this.getPeer(peerId);
        if (!peer) {
            return;
        }
        const cache = this.getPeerStoriesCache(peerId, false);
        if (!cache) {
            const isSubscribed = this.isSubcribedToPeer(peerId);
            const hasStories = peer.stories_max_id !== undefined;
            if (isSubscribed && hasStories) {
                Promise.resolve(this.getPeerStories(peerId)).then((peerStories) => {
                    this.rootScope.dispatchEvent('stories_stories', peerStories);
                });
            }
            return;
        }
        const position = cache.position;
        this.updateListCachePosition(cache);
        if (!position && cache.position) { // added to list
            this.rootScope.dispatchEvent('stories_stories', this.convertPeerStoriesCache(cache));
        }
    }
    checkExpired() {
        const now = tsNow(true);
        let item;
        while (item = this.expiring[0]) {
            if (item.timestamp > now) {
                break;
            }
            this.expiring.shift();
            const cache = this.getPeerStoriesCache(item.peerId, false);
            if (!cache) {
                continue;
            }
            const spliced = indexOfAndSplice(cache.stories, item.id);
            if (spliced !== undefined) {
                this.updateListCachePosition(cache);
                this.rootScope.dispatchEvent('story_expired', { peerId: cache.peerId, id: item.id });
            }
        }
    }
    getChangelogPeerId() {
        return this.changelogPeerId || callbackify(this.apiManager.getAppConfig(), this.setChangelogPeerIdFromAppConfig);
    }
    generateSortIndexForCache(cache) {
        const cacheType = this.getCacheTypeForPeerId(cache.peerId);
        if (!cacheType) {
            return;
        }
        const lastStoryId = cache.stories[cache.stories.length - 1];
        if (!lastStoryId) {
            return;
        }
        const lastStory = cache.storiesMap.get(lastStoryId);
        const unreadType = this.getUnreadType(cache.peerId);
        const isMe = cache.peerId === this.rootScope.myId;
        const isUnread = unreadType !== 'read';
        const isChangelog = cache.peerId === this.changelogPeerId;
        const isPremium = cache.peerId.isUser() ? this.appUsersManager.isPremium(cache.peerId.toUserId()) : false;
        const index = [
            isMe,
            isUnread,
            isChangelog,
            isPremium
        ].map((boolean) => +boolean).join('') + lastStory.date;
        return +index;
    }
    generateListCachePosition(cache) {
        const index = this.generateSortIndexForCache(cache);
        if (!index) {
            return;
        }
        const peer = this.appPeersManager.getPeer(cache.peerId);
        const position = {
            type: peer.pFlags.stories_hidden ? 'archive' : 'stories',
            index
        };
        return position;
    }
    updateListCachePosition(cache) {
        const previousPosition = cache.position;
        const position = this.generateListCachePosition(cache);
        if (deepEqual(previousPosition, position)) {
            return;
        }
        if (previousPosition && previousPosition.type !== (position === null || position === void 0 ? void 0 : position.type)) {
            const previousList = this.lists[previousPosition.type];
            indexOfAndSplice(previousList, cache.peerId);
        }
        cache.position = position;
        if (position) {
            const list = this.lists[position.type];
            insertInDescendSortedArray(list, cache.peerId, (peerId) => {
                const cache = this.getPeerStoriesCache(peerId);
                return cache.position.index;
            });
        }
        this.rootScope.dispatchEvent('stories_position', { peerId: cache.peerId, position });
    }
    getPeerStoriesCache(peerId, create = true) {
        var _a;
        var _b;
        return (_a = (_b = this.cache)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = create ? {
            peerId,
            stories: [],
            pinnedStories: [],
            archiveStories: [],
            pinnedToTop: new Map(),
            storiesMap: new Map(),
            getStoriesPromises: new Map(),
            deleted: new Set(),
            albums: new Map()
        } : undefined);
    }
    convertPeerStoriesCache(cache) {
        return {
            _: 'peerStories',
            peer: this.appPeersManager.getOutputPeer(cache.peerId),
            stories: cache.stories.map((storyId) => cache.storiesMap.get(storyId)),
            max_read_id: cache.maxReadId
        };
    }
    getStoryAlbums(storyItem) {
        var _a;
        return (storyItem === null || storyItem === void 0 ? void 0 : storyItem._) === 'storyItem' ? (_a = storyItem.albums) !== null && _a !== void 0 ? _a : [] : [];
    }
    syncAlbumsCacheForStory(cache, storyItem, oldAlbums = [], allowInsert = true) {
        const newAlbums = new Set(this.getStoryAlbums(storyItem));
        const oldAlbumsSet = new Set(oldAlbums);
        for (const [albumId, album] of cache.albums) {
            const index = album.ids.indexOf(storyItem.id);
            const wasPresent = index !== -1 || oldAlbumsSet.has(albumId);
            const shouldBePresent = newAlbums.has(albumId);
            if (!shouldBePresent) {
                if (index !== -1) {
                    album.ids.splice(index, 1);
                }
                if (wasPresent) {
                    album.count = Math.max(0, album.count - 1);
                }
                continue;
            }
            if (wasPresent) {
                continue;
            }
            if (allowInsert && index === -1) {
                album.ids.push(storyItem.id);
            }
            album.count += 1;
        }
    }
    removeStoryFromAlbumsCache(cache, storyItem) {
        if (!storyItem) {
            return;
        }
        const albums = new Set(this.getStoryAlbums(storyItem));
        for (const [albumId, album] of cache.albums) {
            const index = album.ids.indexOf(storyItem.id);
            const wasPresent = index !== -1 || albums.has(albumId);
            if (index !== -1) {
                album.ids.splice(index, 1);
            }
            if (wasPresent) {
                album.count = Math.max(0, album.count - 1);
            }
        }
    }
    getPinnedStoriesCacheSnapshot(peerId) {
        var _a;
        const cache = this.getPeerStoriesCache(peerId);
        return {
            stories: cache.pinnedStories.map((storyId) => cache.storiesMap.get(storyId)).filter(Boolean),
            count: (_a = cache.pinnedCount) !== null && _a !== void 0 ? _a : cache.pinnedStories.length,
            loaded: !!cache.pinnedLoadedAll
        };
    }
    getAlbumStoriesCacheSnapshot(peerId, albumId) {
        var _a;
        const cache = this.getPeerStoriesCache(peerId);
        const album = cache.albums.get(albumId);
        const stories = album ?
            album.ids.map((storyId) => cache.storiesMap.get(storyId)).filter(Boolean) :
            [];
        return {
            stories,
            count: (_a = album === null || album === void 0 ? void 0 : album.count) !== null && _a !== void 0 ? _a : stories.length,
            loaded: !!(album === null || album === void 0 ? void 0 : album.loadedAll)
        };
    }
    saveStoryItem(storyItem, cache, cacheType, syncAlbumsCache) {
        var _a, _b;
        if (TEST_NO_STORIES || !storyItem || storyItem._ === 'storyItemDeleted') {
            return;
        }
        const oldStoryItem = cache.storiesMap.get(storyItem.id);
        const oldStoryAlbums = this.getStoryAlbums(oldStoryItem).slice();
        const oldIsSkipped = (oldStoryItem === null || oldStoryItem === void 0 ? void 0 : oldStoryItem._) === 'storyItemSkipped';
        const isSkipped = storyItem._ === 'storyItemSkipped';
        if (isSkipped && oldStoryItem && !oldIsSkipped) {
            return oldStoryItem;
        }
        if (!isSkipped) {
            const mediaContext = {
                type: 'storyItem',
                peerId: cache.peerId,
                storyId: storyItem.id
            };
            this.appMessagesManager.saveMessageMedia(storyItem, 'media', mediaContext);
            const mediaAreas = storyItem.media_areas;
            mediaAreas === null || mediaAreas === void 0 ? void 0 : mediaAreas.forEach((mediaArea) => {
                mediaArea.msg_id =
                    this.appMessagesIdsManager.generateMessageId(mediaArea.msg_id, mediaArea.channel_id);
            });
        }
        const pinnedToTopIndex = cache.pinnedToTop.get(storyItem.id);
        const modifiedPinnedToTop = storyItem.pinnedIndex !== pinnedToTopIndex;
        if (modifiedPinnedToTop) {
            storyItem.pinnedIndex = pinnedToTopIndex;
        }
        let modifiedPinned;
        if (cacheType !== StoriesCacheType.Pinned) {
            const wasPinned = !!((_a = oldStoryItem === null || oldStoryItem === void 0 ? void 0 : oldStoryItem.pFlags) === null || _a === void 0 ? void 0 : _a.pinned);
            const newPinned = !!((_b = storyItem.pFlags) === null || _b === void 0 ? void 0 : _b.pinned);
            if (wasPinned !== newPinned) {
                if (newPinned) {
                    if (cache.pinnedLoadedAll ||
                        (cache.pinnedStories.length && storyItem.id > cache.pinnedStories[cache.pinnedStories.length - 1])) {
                        insertStory(cache.pinnedStories, storyItem, true, StoriesCacheType.Pinned, cache.pinnedToTop);
                        modifiedPinned = true;
                    }
                }
                else if (indexOfAndSplice(cache.pinnedStories, storyItem.id)) {
                    modifiedPinned = true;
                }
                if (modifiedPinned && cache.pinnedCount !== undefined) {
                    cache.pinnedCount = Math.max(0, cache.pinnedCount + (newPinned ? 1 : -1));
                }
            }
        }
        let modifiedArchive;
        if (cacheType !== StoriesCacheType.Archive && cache.peerId === this.appPeersManager.peerId) {
            if (!cache.archiveStories.includes(storyItem.id) && (cache.archiveLoadedAll ||
                (cache.archiveStories.length && storyItem.id > cache.archiveStories[cache.archiveStories.length - 1]))) {
                insertStory(cache.archiveStories, storyItem, true, StoriesCacheType.Archive);
                modifiedArchive = true;
                if (cache.archiveCount !== undefined) {
                    ++cache.archiveCount;
                }
            }
        }
        if (cacheType === StoriesCacheType.Stories) {
            if (TEST_EXPIRING) {
                storyItem.expire_date = tsNow(true) + TEST_EXPIRING;
            }
            const pos = this.expiring.findIndex((item) => item.peerId === cache.peerId && item.id === storyItem.id);
            insertInDescendSortedArray(this.expiring, { peerId: cache.peerId, id: storyItem.id, timestamp: storyItem.expire_date }, (item) => 0x7FFFFFFF - (item.timestamp), pos);
        }
        if (cacheType) {
            const array = cache[cacheType];
            insertStory(array, storyItem, true, cacheType, cache.pinnedToTop);
        }
        if (!oldStoryItem) {
            cache.storiesMap.set(storyItem.id, storyItem);
        }
        else {
            if (!oldIsSkipped && !isSkipped && storyItem.pFlags.min) {
                const preserve = ['privacy', 'views'];
                for (const key of preserve) {
                    // @ts-ignore
                    storyItem[key] = oldStoryItem[key];
                }
            }
            if (!oldIsSkipped && !isSkipped && storyItem.pFlags.min) {
                const preserveFlags = ['out'];
                for (const key of preserveFlags) {
                    // @ts-ignore
                    storyItem.pFlags[key] = oldStoryItem.pFlags[key];
                }
            }
            safeReplaceObject(oldStoryItem, storyItem);
        }
        if (syncAlbumsCache && typeof (cacheType) !== 'object') {
            this.syncAlbumsCacheForStory(cache, oldStoryItem || storyItem, oldStoryAlbums, true);
        }
        if (oldStoryItem || modifiedPinned || modifiedArchive || modifiedPinnedToTop) {
            this.rootScope.dispatchEvent('story_update', {
                peerId: cache.peerId,
                story: oldStoryItem || storyItem,
                modifiedPinned,
                modifiedArchive,
                modifiedPinnedToTop
            });
        }
        return oldStoryItem || storyItem;
    }
    saveStoryItems(storyItems, cache, cacheType, syncAlbumsCache) {
        // if((storyItems as any).saved) return storyItems;
        // (storyItems as any).saved = true;
        const indexesToDelete = [];
        const newStoryItems = storyItems.map((storyItem, idx) => {
            storyItem = this.saveStoryItem(storyItem, cache, cacheType, syncAlbumsCache);
            if (!storyItem) {
                indexesToDelete.push(idx);
            }
            return storyItem;
        });
        forEachReverse(indexesToDelete, (idx) => {
            newStoryItems.splice(idx, 1);
        });
        if (cache.stories.length && cacheType === StoriesCacheType.Stories) { // * fix peer missing flag
            const peer = this.getPeer(cache.peerId);
            if (!peer.stories_max_id) {
                const storyItem = cache.storiesMap.get(cache.stories[cache.stories.length - 1]);
                const newPeer = Object.assign(Object.assign({}, peer), { stories_max_id: {
                        _: 'recentStory',
                        pFlags: {
                            live: storyItem.pFlags.live
                        },
                        max_id: storyItem.id
                    } });
                if (cache.peerId.isUser())
                    this.appUsersManager.saveApiUsers([newPeer]);
                else
                    this.appChatsManager.saveApiChats([newPeer]);
            }
        }
        this.updateListCachePosition(cache);
        return newStoryItems;
    }
    getPeer(peerId) {
        return this.appPeersManager.getPeer(peerId);
    }
    saveApiPeerStories(peer, oldPeer) {
        if (peer._ !== 'channel' && peer._ !== 'user') {
            return;
        }
        const wasStories = oldPeer.stories_max_id ? true : (oldPeer.pFlags.stories_unavailable ? false : undefined);
        let newStories = peer.stories_max_id ? true : (peer.pFlags.stories_unavailable ? false : undefined);
        if (wasStories !== newStories) {
            if (newStories === undefined) {
                if (wasStories) {
                    peer.stories_max_id = oldPeer.stories_max_id;
                }
                newStories = wasStories;
            } /*  else {
              if(!newStories) {
                delete peer.pFlags.stories_unavailable;
              }
            } */
        }
        const wasStoriesHidden = oldPeer.pFlags.stories_hidden;
        const newStoriesHidden = peer.pFlags.stories_hidden;
        return () => {
            if (TEST_NO_STORIES) {
                return;
            }
            const peerId = peer.id.toPeerId(peer._ !== 'user');
            if (wasStories !== newStories && newStories !== undefined) {
                this.rootScope.dispatchEvent('peer_stories', { peerId, available: newStories });
            }
            if (wasStoriesHidden !== newStoriesHidden) {
                this.rootScope.dispatchEvent('peer_stories_hidden', { peerId, hidden: newStoriesHidden });
            }
        };
    }
    saveStoriesStories(storiesStories, cache, cacheType, syncAlbumsCache) {
        this.appPeersManager.saveApiPeers(storiesStories);
        const storyItems = this.saveStoryItems(storiesStories.stories, cache, cacheType, syncAlbumsCache);
        if (TEST_NO_STORIES) {
            storyItems.splice(0, Infinity);
        }
        return storyItems;
    }
    savePeerStories(peerStories) {
        var _a;
        const peerId = this.appPeersManager.getPeerId(peerStories.peer);
        const cache = this.getPeerStoriesCache(peerId);
        if (TEST_NO_STORIES) {
            peerStories.stories = [];
        }
        if (TEST_SKIPPED) {
            peerStories.stories = peerStories.stories.map((storyItem) => {
                return {
                    _: 'storyItemSkipped',
                    id: storyItem.id,
                    date: storyItem.date,
                    expire_date: (Date.now() / 1000 | 0) + 86400,
                    pFlags: {}
                };
            });
        }
        const cacheType = this.getCacheTypeForPeerId(peerId, true);
        cache.maxReadId = (_a = peerStories.max_read_id) !== null && _a !== void 0 ? _a : 0;
        peerStories.stories = this.saveStoryItems(peerStories.stories, cache, cacheType, true);
        if (cache.dispatchStoriesEvent) {
            delete cache.dispatchStoriesEvent;
            this.rootScope.dispatchEvent('peer_stories', {
                peerId,
                available: cache.stories.length > 0
            });
        }
        return peerStories;
    }
    getUnreadType(peerId, storyId, cache = this.getPeerStoriesCache(peerId)) {
        storyId !== null && storyId !== void 0 ? storyId : (storyId = cache.stories[cache.stories.length - 1]);
        if (!storyId && !cache.dispatchStoriesEvent) {
            cache.dispatchStoriesEvent = true;
            this.getPeerStories(peerId);
        }
        if (!storyId) {
            return;
        }
        return storyId > cache.maxReadId ? (cache.storiesMap.get(storyId).pFlags.close_friends ? 'close' : 'unread') : 'read';
    }
    getPeerStoriesSegments(peerId) {
        const cache = this.getPeerStoriesCache(peerId);
        if (cache.maxReadId === undefined) {
            return callbackify(this.getPeerStories(peerId), () => this.getPeerStoriesSegments(peerId));
        }
        if (!cache.stories.length) {
            return;
        }
        const segments = [];
        let lastSegment;
        cache.stories.forEach((storyId) => {
            const type = this.getUnreadType(peerId, storyId, cache);
            if ((lastSegment === null || lastSegment === void 0 ? void 0 : lastSegment.type) !== type) {
                lastSegment = {
                    length: 1,
                    type
                };
                segments.push(lastSegment);
            }
            else {
                ++lastSegment.length;
            }
        });
        return segments;
    }
    getPeersStoriesSegments(peerIds) {
        return Promise.all(peerIds.map((peerId) => __awaiter(this, void 0, void 0, function* () {
            return ({
                peerId,
                segments: yield this.getPeerStoriesSegments(peerId)
            });
        })));
    }
    deleteStories(peerId, ids) {
        const cache = this.getPeerStoriesCache(peerId);
        const savedItems = [];
        for (const id of ids) {
            const item = cache.storiesMap.get(id);
            if (item)
                savedItems.push(item);
            this.handleDeletedStory(cache, id);
        }
        const promise = this.apiManager.invokeApi('stories.deleteStories', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            id: ids
        });
        promise.catch(() => {
            for (const item of savedItems) {
                cache.deleted.delete(item.id);
                this.apiUpdatesManager.processLocalUpdate({
                    _: 'updateStory',
                    peer: this.appPeersManager.getOutputPeer(peerId),
                    story: item
                });
            }
        });
        return promise;
    }
    togglePinned(peerId, storyId, pinned) {
        storyId = toArray(storyId);
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.togglePinned',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                id: storyId,
                pinned
            },
            processResult: (result) => {
                if (!result.length) {
                    return;
                }
                const cache = this.getPeerStoriesCache(peerId);
                const newStories = result.map((storyId) => {
                    const story = cache.storiesMap.get(storyId);
                    if ((story === null || story === void 0 ? void 0 : story._) !== 'storyItem') {
                        return;
                    }
                    // if(pinned) story.pFlags.pinned = true;
                    // else delete story.pFlags.pinned;
                    return Object.assign(Object.assign({}, story), { pFlags: Object.assign(Object.assign({}, story.pFlags), { pinned: pinned || undefined }) });
                });
                this.saveStoryItems(newStories, cache, undefined, true);
            }
        });
    }
    togglePinnedToTop(peerId, storyIds, pin) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const oldPins = [...this.getPeerStoriesCache(peerId).pinnedToTop.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id);
            const newPins = pin ? oldPins.concat(storyIds) : oldPins.filter((id) => !storyIds.includes(id));
            const appConfig = yield this.apiManager.getAppConfig();
            const limit = (_a = appConfig.stories_pinned_to_top_count_max) !== null && _a !== void 0 ? _a : 3;
            if (newPins.length > limit) {
                const error = makeError('STORY_ID_TOO_MANY', '' + limit);
                throw error;
            }
            return this.apiManager.invokeApiSingleProcess({
                method: 'stories.togglePinnedToTop',
                params: {
                    peer: this.appPeersManager.getInputPeerById(peerId),
                    id: newPins
                },
                processResult: () => {
                    const cache = this.getPeerStoriesCache(peerId);
                    const pinnedToTop = cache.pinnedToTop;
                    storyIds.forEach((storyId) => {
                        const storyItem = this.getStoryByIdCached(peerId, storyId);
                        if (pin)
                            pinnedToTop.set(storyId, pinnedToTop.size);
                        else
                            pinnedToTop.delete(storyId);
                        this.saveStoryItem(storyItem, cache, StoriesCacheType.Pinned);
                    });
                }
            });
        });
    }
    hasArchive() {
        return this.lists.archive.length > 0;
    }
    getAllStories(next, state, hidden) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.getAllStories',
            params: {
                next,
                state,
                hidden
            },
            processResult: (storiesAllStories) => {
                assumeType(storiesAllStories);
                this.appPeersManager.saveApiPeers(storiesAllStories);
                storiesAllStories.peer_stories = storiesAllStories.peer_stories
                    .map((peerStories) => this.savePeerStories(peerStories))
                    .filter((peerStories) => peerStories.stories.length);
                this.onUpdateStoriesStealthMode({
                    _: 'updateStoriesStealthMode',
                    stealth_mode: storiesAllStories.stealth_mode
                });
                return storiesAllStories;
            }
        });
    }
    getPeerStories(peerId) {
        const cache = this.getPeerStoriesCache(peerId);
        if (cache.maxReadId !== undefined) {
            return this.convertPeerStoriesCache(cache);
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.getPeerStories',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId)
            },
            processResult: (storiesPeerStories) => {
                this.appPeersManager.saveApiPeers(storiesPeerStories);
                return this.savePeerStories(storiesPeerStories.stories);
            }
        });
    }
    getCachedStories(cache, pinned, limit, offsetId) {
        var _a;
        let array = pinned ? cache.pinnedStories : cache.archiveStories;
        if (pinned && ((_a = cache.pinnedToTop) === null || _a === void 0 ? void 0 : _a.size) && offsetId) {
            array = array.slice(cache.pinnedToTop.size);
        }
        const index = offsetId ? array.findIndex((storyId) => storyId < offsetId) : 0;
        if (index !== -1) {
            const sliced = array.slice(index, index + limit);
            if (sliced.length === limit || (pinned ? cache.pinnedLoadedAll : cache.archiveLoadedAll)) {
                return sliced.map((storyId) => cache.storiesMap.get(storyId));
            }
        }
    }
    processLoadedStoriesStories(cache, pinned, limit, storiesStories) {
        if (pinned) {
            cache.pinnedToTop = new Map((storiesStories.pinned_to_top || []).map((storyId, idx) => [storyId, idx]));
        }
        const length = storiesStories.stories.length;
        const storyItems = this.saveStoriesStories(storiesStories, cache, pinned ? StoriesCacheType.Pinned : StoriesCacheType.Archive);
        if (pinned) {
            cache.pinnedCount = storiesStories.count;
        }
        else {
            cache.archiveCount = storiesStories.count;
        }
        const array = pinned ? cache.pinnedStories : cache.archiveStories;
        if (array.length === storiesStories.count || length < limit) {
            if (pinned)
                cache.pinnedLoadedAll = true;
            else
                cache.archiveLoadedAll = true;
        }
        return { count: storiesStories.count, stories: storyItems, pinnedToTop: pinned ? cache.pinnedToTop : undefined };
    }
    getCachedAlbumsList(peerId) {
        var _a, _b;
        const cache = this.getPeerStoriesCache(peerId);
        return (_b = (_a = cache.albumsOrder) === null || _a === void 0 ? void 0 : _a.map((albumId) => cache.albums.get(albumId).info)) !== null && _b !== void 0 ? _b : [];
    }
    getAlbums(peerId, revalidate = false) {
        const cache = this.getPeerStoriesCache(peerId);
        if (!revalidate && cache.albumsOrder) {
            return cache.albumsOrder.map((albumId) => cache.albums.get(albumId).info);
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.getAlbums',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                hash: cache.albumsHash
            },
            processResult: (response) => {
                if (response._ === 'stories.albumsNotModified') {
                    return cache.albumsOrder.map((albumId) => cache.albums.get(albumId).info);
                }
                cache.albumsOrder = [];
                for (const album of response.albums) {
                    if (album.icon_photo)
                        this.appPhotosManager.savePhoto(album.icon_photo);
                    if (album.icon_video)
                        this.appDocsManager.saveDoc(album.icon_video);
                    cache.albumsOrder.push(album.album_id);
                    cache.albums.set(album.album_id, {
                        info: album,
                        ids: [],
                        count: 0,
                        loadedAll: false
                    });
                }
                cache.albumsHash = response.hash;
                return response.albums;
            }
        });
    }
    getPinnedStories(peerId, limit, offsetId = 0) {
        var _a;
        const cache = this.getPeerStoriesCache(peerId);
        const slice = this.getCachedStories(cache, true, limit, offsetId);
        if (slice) {
            return { count: (_a = cache.pinnedCount) !== null && _a !== void 0 ? _a : cache.pinnedStories.length, stories: slice, pinnedToTop: cache.pinnedToTop };
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.getPinnedStories',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                limit,
                offset_id: offsetId
            },
            processResult: (response) => {
                this.processLoadedStoriesStories(cache, true, limit, response);
                return this.getPinnedStories(peerId, limit, offsetId);
            }
        });
    }
    getAlbumStories(peerId, albumId, limit, offsetId = 0) {
        var _a;
        const cache = this.getPeerStoriesCache(peerId);
        let cachedAlbum = cache.albums.get(albumId);
        if (!cachedAlbum) {
            const result = this.getAlbums(peerId);
            const after = () => {
                cachedAlbum = cache.albums.get(albumId);
                if (!cachedAlbum)
                    return { count: 0, stories: [] };
                return this.getAlbumStories(peerId, albumId, limit, offsetId);
            };
            return result instanceof Promise ? result.then(after) : after();
        }
        let slice;
        const index = offsetId ? cachedAlbum.ids.findIndex((storyId) => storyId < offsetId) : 0;
        if (index !== -1) {
            const sliced = cachedAlbum.ids.slice(index, index + limit);
            if (sliced.length === limit || cachedAlbum.loadedAll) {
                slice = sliced.map((storyId) => cache.storiesMap.get(storyId));
            }
        }
        if (slice) {
            return { count: cachedAlbum.count, stories: slice };
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.getAlbumStories',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                album_id: albumId,
                limit,
                offset: (_a = cachedAlbum === null || cachedAlbum === void 0 ? void 0 : cachedAlbum.ids.length) !== null && _a !== void 0 ? _a : 0
            },
            processResult: (response) => {
                this.saveStoriesStories(response, cache);
                for (const story of response.stories) {
                    if (story._ !== 'storyItemDeleted' && !cachedAlbum.ids.includes(story.id)) {
                        cachedAlbum.ids.push(story.id);
                    }
                }
                cachedAlbum.count = response.count;
                cachedAlbum.loadedAll = cachedAlbum.ids.length === response.count;
                return this.getAlbumStories(peerId, albumId, limit, offsetId);
            }
        });
    }
    createAlbum(peerId, title, storyIds) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            const album = yield this.apiManager.invokeApi('stories.createAlbum', {
                peer: this.appPeersManager.getInputPeerById(peerId),
                title,
                stories: storyIds !== null && storyIds !== void 0 ? storyIds : []
            });
            const cache = this.getPeerStoriesCache(peerId);
            cache.albums.set(album.album_id, {
                info: album,
                ids: (_a = storyIds === null || storyIds === void 0 ? void 0 : storyIds.slice()) !== null && _a !== void 0 ? _a : [],
                count: (_b = storyIds === null || storyIds === void 0 ? void 0 : storyIds.length) !== null && _b !== void 0 ? _b : 0,
                loadedAll: true
            });
            if (!cache.albumsOrder)
                cache.albumsOrder = [];
            cache.albumsOrder.push(album.album_id);
            cache.albumsHash = undefined;
            this.rootScope.dispatchEvent('story_album_created', {
                peerId,
                albumId: album.album_id,
                albums: this.getCachedAlbumsList(peerId)
            });
            return album;
        });
    }
    updateAlbum(peerId, albumId, opts) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d, _e, _f;
            const cache = this.getPeerStoriesCache(peerId);
            const cachedAlbum = cache.albums.get(albumId);
            // snapshot
            const oldCachedIds = cachedAlbum === null || cachedAlbum === void 0 ? void 0 : cachedAlbum.ids.slice();
            const oldCachedCount = cachedAlbum === null || cachedAlbum === void 0 ? void 0 : cachedAlbum.count;
            const oldStoryAlbums = new Map();
            // optimistically update cache and dispatch
            if (opts.addStories) {
                for (const id of opts.addStories) {
                    const s = this.getStoryByIdCached(peerId, id);
                    if ((s === null || s === void 0 ? void 0 : s._) === 'storyItem') {
                        oldStoryAlbums.set(id, (_a = s.albums) === null || _a === void 0 ? void 0 : _a.slice());
                        (_b = s.albums) !== null && _b !== void 0 ? _b : (s.albums = []);
                        if (!s.albums.includes(albumId))
                            s.albums.push(albumId);
                    }
                }
            }
            if (opts.deleteStories) {
                for (const id of opts.deleteStories) {
                    const s = this.getStoryByIdCached(peerId, id);
                    if ((s === null || s === void 0 ? void 0 : s._) === 'storyItem') {
                        oldStoryAlbums.set(id, (_c = s.albums) === null || _c === void 0 ? void 0 : _c.slice());
                        if (s.albums)
                            s.albums = s.albums.filter((a) => a !== albumId);
                    }
                }
            }
            if (cachedAlbum) {
                if (opts.addStories) {
                    let addedCount = 0;
                    for (const id of opts.addStories) {
                        const hadId = cachedAlbum.ids.includes(id);
                        const hadAlbum = hadId || ((_d = oldStoryAlbums.get(id)) === null || _d === void 0 ? void 0 : _d.includes(albumId));
                        if (!hadId)
                            cachedAlbum.ids.push(id);
                        if (!hadAlbum)
                            ++addedCount;
                    }
                    cachedAlbum.count += addedCount;
                }
                if (opts.deleteStories) {
                    let deletedCount = 0;
                    const deleteSet = new Set(opts.deleteStories);
                    for (const id of deleteSet) {
                        if (cachedAlbum.ids.includes(id) || ((_e = oldStoryAlbums.get(id)) === null || _e === void 0 ? void 0 : _e.includes(albumId))) {
                            ++deletedCount;
                        }
                    }
                    cachedAlbum.ids = cachedAlbum.ids.filter((id) => !opts.deleteStories.includes(id));
                    cachedAlbum.count = Math.max(0, cachedAlbum.count - deletedCount);
                }
                if (opts.title) {
                    cachedAlbum.info.title = opts.title;
                }
            }
            cache.albumsHash = undefined;
            const addedItems = (_f = opts.addStories) === null || _f === void 0 ? void 0 : _f.map((id) => this.getStoryByIdCached(peerId, id)).filter((s) => !!s && s._ === 'storyItem');
            this.rootScope.dispatchEvent('story_album_updated', {
                peerId,
                albumId,
                addStories: (addedItems === null || addedItems === void 0 ? void 0 : addedItems.length) ? addedItems : undefined,
                deleteStories: opts.deleteStories,
                albums: this.getCachedAlbumsList(peerId)
            });
            try {
                const album = yield this.apiManager.invokeApi('stories.updateAlbum', {
                    peer: this.appPeersManager.getInputPeerById(peerId),
                    album_id: albumId,
                    title: opts.title,
                    add_stories: opts.addStories,
                    delete_stories: opts.deleteStories
                });
                if (cachedAlbum)
                    cachedAlbum.info = album;
                return album;
            }
            catch (err) {
                // revert caches and dispatch
                for (const [id, oldAlbums] of oldStoryAlbums) {
                    const s = this.getStoryByIdCached(peerId, id);
                    if ((s === null || s === void 0 ? void 0 : s._) === 'storyItem')
                        s.albums = oldAlbums;
                }
                if (cachedAlbum) {
                    cachedAlbum.ids = oldCachedIds;
                    cachedAlbum.count = oldCachedCount;
                }
                cache.albumsHash = undefined;
                this.rootScope.dispatchEvent('story_album_updated', {
                    peerId,
                    albumId,
                    albums: this.getCachedAlbumsList(peerId)
                });
                throw err;
            }
        });
    }
    deleteAlbum(peerId, albumId) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.apiManager.invokeApi('stories.deleteAlbum', {
                peer: this.appPeersManager.getInputPeerById(peerId),
                album_id: albumId
            });
            const cache = this.getPeerStoriesCache(peerId);
            cache.albums.delete(albumId);
            if (cache.albumsOrder) {
                cache.albumsOrder = cache.albumsOrder.filter((id) => id !== albumId);
            }
            cache.albumsHash = undefined;
            this.rootScope.dispatchEvent('story_album_deleted', { peerId, albumId, albums: this.getCachedAlbumsList(peerId) });
        });
    }
    getStoriesArchive(peerId, limit, offsetId = 0) {
        var _a;
        const cache = this.getPeerStoriesCache(peerId);
        const slice = this.getCachedStories(cache, false, limit, offsetId);
        if (slice) {
            return { count: (_a = cache.archiveCount) !== null && _a !== void 0 ? _a : cache.archiveStories.length, stories: slice, pinnedToTop: undefined };
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.getStoriesArchive',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                limit,
                offset_id: offsetId
            },
            processResult: this.processLoadedStoriesStories.bind(this, cache, false, limit)
        });
    }
    fetchSingleStories(cache) {
        var _a;
        return (_a = cache.getStoriesPromise) !== null && _a !== void 0 ? _a : (cache.getStoriesPromise = pause(0).then(() => {
            const ids = [...cache.getStoriesPromises.keys()];
            const promise = this.apiManager.invokeApi('stories.getStoriesByID', {
                peer: this.appPeersManager.getInputPeerById(cache.peerId),
                id: ids
            }, { floodMaxTimeout: Infinity });
            const resolve = (storyItems) => {
                const map = new Map(storyItems.map((storyItem) => [storyItem.id, storyItem]));
                for (const id of ids) {
                    const storyItem = map.get(id);
                    if (!storyItem) {
                        this.handleDeletedStory(cache, id);
                    }
                    const promise = cache.getStoriesPromises.get(id);
                    cache.getStoriesPromises.delete(id);
                    promise.resolve(storyItem);
                }
            };
            promise.then((storiesStories) => {
                const storyItems = this.saveStoriesStories(storiesStories, cache, undefined, true);
                resolve(storyItems);
            }, () => {
                resolve([]);
            }).then(() => {
                cache.getStoriesPromise = undefined;
                if (cache.getStoriesPromises.size) {
                    this.fetchSingleStories(cache);
                }
                this.rootScope.dispatchEvent('stories_downloaded', { peerId: cache.peerId, ids });
            });
        }));
    }
    getStoryByIdCached(peerId, id) {
        const cache = this.getPeerStoriesCache(peerId);
        return cache.storiesMap.get(id);
    }
    getStoryById(peerId, id, overwrite) {
        const cache = this.getPeerStoriesCache(peerId);
        const storyItem = cache.storiesMap.get(id);
        if (cache.deleted.has(id)) {
            return undefined;
        }
        else if ((storyItem === null || storyItem === void 0 ? void 0 : storyItem._) === 'storyItem' && !overwrite) {
            return storyItem;
        }
        else {
            let promise = cache.getStoriesPromises.get(id);
            if (promise) {
                return promise;
            }
            cache.getStoriesPromises.set(id, promise = deferredPromise());
            this.fetchSingleStories(cache);
            return promise;
        }
    }
    getStoriesById(peerId, ids, overwrite) {
        const arr = ids.map((id) => {
            return this.getStoryById(peerId, id, overwrite);
        });
        const hasPromise = arr.some((item) => item instanceof Promise);
        return hasPromise ? Promise.all(arr) : arr;
    }
    readStories(peerId, maxId) {
        const cache = this.getPeerStoriesCache(peerId);
        if (cache.maxReadId !== undefined && cache.maxReadId >= maxId) {
            return;
        }
        this.apiUpdatesManager.processLocalUpdate({
            _: 'updateReadStories',
            peer: this.appPeersManager.getOutputPeer(peerId),
            max_id: maxId
        });
        if (TEST_READ || this.appUgramManager.shouldSuppressStoryViews()) {
            return;
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.readStories',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                max_id: maxId
            }
        });
    }
    incrementStoryViews(peerId, ids) {
        if (this.appUgramManager.shouldSuppressStoryViews()) {
            return Promise.resolve();
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.incrementStoryViews',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                id: ids
            }
        });
    }
    getStoryViewsList(peerId, id, limit, offset = '', q, justContacts) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.getStoryViewsList',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                id,
                limit,
                offset,
                q,
                just_contacts: justContacts
            },
            processResult: (storiesStoryViews) => {
                this.appPeersManager.saveApiPeers(storiesStoryViews);
                storiesStoryViews.views.forEach((storyView) => {
                    storyView.message = this.appMessagesManager.saveMessage(storyView.message);
                    storyView.story = storyView.story && this.appStoriesManager.saveStoryItem(storyView.story, this.appStoriesManager.getPeerStoriesCache(this.appPeersManager.getPeerId(storyView.peer_id)));
                });
                const views = storiesStoryViews.views.filter((storyView) => {
                    return storyView._ === 'storyView';
                });
                return {
                    count: storiesStoryViews.count,
                    views: views,
                    nextOffset: storiesStoryViews.next_offset
                };
            }
        });
    }
    getStoriesViews(peerId, ids) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.getStoriesViews',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                id: ids
            },
            processResult: (storiesStoryViews) => {
                this.appPeersManager.saveApiPeers(storiesStoryViews);
                const cache = this.getPeerStoriesCache(this.appPeersManager.peerId);
                storiesStoryViews.views.forEach((views, idx) => {
                    const id = ids[idx];
                    const storyItem = cache.storiesMap.get(id);
                    if (!storyItem) {
                        return;
                    }
                    this.saveStoryItems([Object.assign(Object.assign({}, storyItem), { views })], cache);
                });
                return storiesStoryViews.views;
            }
        });
    }
    report(peerId, id, option, message) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.report',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                id,
                option,
                message
            }
        });
    }
    sendReaction(peerId, id, reaction) {
        var _a, _b, _c;
        reaction !== null && reaction !== void 0 ? reaction : (reaction = { _: 'reactionEmpty' });
        const story = this.getStoryByIdCached(peerId, id);
        const views = story.views;
        const newSentReaction = reaction._ === 'reactionEmpty' ? undefined : reaction;
        if (views) {
            const unsetPreviousReaction = () => {
                var _a;
                const reactionCount = (_a = views.reactions) === null || _a === void 0 ? void 0 : _a.find((reactionCount) => reactionsEqual(reactionCount.reaction, story.sent_reaction));
                if (reactionCount) {
                    --reactionCount.count;
                    if (!reactionCount.count) {
                        indexOfAndSplice(views.reactions, reactionCount);
                    }
                }
            };
            (_a = views.reactions_count) !== null && _a !== void 0 ? _a : (views.reactions_count = 0);
            if (!story.sent_reaction && newSentReaction) {
                ++views.reactions_count;
            }
            else if (story.sent_reaction && !newSentReaction) {
                --views.reactions_count;
            }
            unsetPreviousReaction();
            if (newSentReaction) {
                let reactionCount = (_b = views.reactions) === null || _b === void 0 ? void 0 : _b.find((reactionCount) => reactionsEqual(reactionCount.reaction, newSentReaction));
                if (!reactionCount) {
                    (_c = views.reactions) !== null && _c !== void 0 ? _c : (views.reactions = []);
                    views.reactions.push(reactionCount = {
                        _: 'reactionCount',
                        reaction: newSentReaction,
                        count: 0
                    });
                }
                ++reactionCount.count;
            }
        }
        this.saveStoryItems([Object.assign(Object.assign({}, story), { sent_reaction: newSentReaction })], this.getPeerStoriesCache(peerId));
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.sendReaction',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                reaction,
                story_id: id
            },
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
    handleDeletedStory(cache, id) {
        cache.deleted.add(id);
        const storyItem = cache.storiesMap.get(id);
        const hadPinned = cache.pinnedStories.includes(id);
        const hadArchive = cache.archiveStories.includes(id);
        if (!cache.storiesMap.delete(id)) {
            return;
        }
        [
            cache.stories,
            cache.pinnedStories,
            cache.archiveStories
        ].forEach((array) => {
            indexOfAndSplice(array, id);
        });
        if (hadPinned && cache.pinnedCount !== undefined) {
            cache.pinnedCount = Math.max(0, cache.pinnedCount - 1);
        }
        if (hadArchive && cache.archiveCount !== undefined) {
            cache.archiveCount = Math.max(0, cache.archiveCount - 1);
        }
        this.removeStoryFromAlbumsCache(cache, storyItem);
        this.updateListCachePosition(cache);
        this.rootScope.dispatchEvent('story_deleted', { peerId: cache.peerId, id });
    }
    isSubcribedToPeer(peerId) {
        if (peerId.isUser()) {
            return this.appUsersManager.isContact(peerId.toUserId());
        }
        else {
            const chatId = peerId.toChatId();
            return (this.appChatsManager.isBroadcast(chatId) || this.appChatsManager.isMegagroup(chatId)) &&
                this.appChatsManager.isInChat(chatId);
        }
    }
    getCacheTypeForPeerId(peerId, ignoreNoSubscription) {
        if (!this.isSubcribedToPeer(peerId) &&
            peerId !== this.changelogPeerId &&
            !ignoreNoSubscription) {
            return;
        }
        return StoriesCacheType.Stories;
        // return user.pFlags.stories_hidden && this.appPeersManager.peerId === peerId ?
        //   StoriesCacheType.Archive :
        //   StoriesCacheType.Stories;
    }
    isStoryExpired(story) {
        return story.expire_date <= tsNow(true);
    }
    hasRights(peerId, storyId, right) {
        if (peerId.isUser()) {
            return this.appPeersManager.peerId === peerId;
        }
        const chatId = peerId.toChatId();
        const story = this.getStoryByIdCached(peerId, storyId);
        const isMyStory = !!story.pFlags.out;
        const canEdit = this.appChatsManager.hasRights(chatId, 'edit_stories');
        const canPost = this.appChatsManager.hasRights(chatId, 'post_stories');
        const canDelete = this.appChatsManager.hasRights(chatId, 'delete_stories');
        switch (right) {
            case 'send': {
                return canPost;
            }
            case 'edit': {
                return !isMyStory ? canEdit : canPost;
            }
            case 'delete': {
                return !isMyStory ? canDelete : canPost;
            }
            case 'archive': {
                return canEdit;
            }
            case 'pin': {
                return canEdit;
            }
            default: {
                return false;
            }
        }
    }
    hasRightsMany(peerId, storyIds, right) {
        return storyIds.every((storyId) => this.hasRights(peerId, storyId, right));
    }
    cantPinDeleteStories(peerId, storyIds) {
        let cantPin = !storyIds.length, cantDelete = !storyIds.length;
        for (const storyId of storyIds) {
            if (!cantPin) {
                cantPin = !this.hasRights(peerId, storyId, 'pin');
            }
            if (!cantDelete) {
                cantDelete = !this.hasRights(peerId, storyId, 'delete');
            }
            if (cantPin && cantDelete)
                break;
        }
        return { cantPin, cantDelete };
    }
    toggleStoriesHidden(peerId, hidden) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.togglePeerStoriesHidden',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId),
                hidden
            },
            processResult: () => {
                const peer = this.getPeer(peerId);
                const pFlags = Object.assign({}, peer.pFlags);
                if (hidden)
                    pFlags.stories_hidden = true;
                else
                    delete pFlags.stories_hidden;
                const newPeer = Object.assign(Object.assign({}, peer), { pFlags });
                if (peerId.isUser())
                    this.appUsersManager.saveApiUsers([newPeer]);
                else
                    this.appChatsManager.saveApiChats([newPeer]);
                this.appNotificationsManager.toggleStoriesMute(peerId, hidden, true);
            }
        });
    }
    activateStealthMode() {
        // this.apiUpdatesManager.processLocalUpdate({
        //   _: 'updateStoriesStealthMode',
        //   stealth_mode: {
        //     _: 'storiesStealthMode',
        //     active_until_date: tsNow(true) + 1000 * 60 * 60 * 24 * 30,
        //     cooldown_until_date: tsNow(true) + 1000 * 60 * 60 * 24 * 30
        //   }
        // });
        // return;
        return this.apiManager.invokeApiSingleProcess({
            method: 'stories.activateStealthMode',
            params: {
                past: true,
                future: true
            },
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
    getStealthMode() {
        return this.stealthMode || this.getAllStories().then(() => this.stealthMode);
    }
    notifyAboutStory(peerId, story, maxReadId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            // * don't notify about our own stories
            if (peerId === this.appPeersManager.peerId || ((_a = story.pFlags) === null || _a === void 0 ? void 0 : _a.out)) {
                return;
            }
            // * a story at or below maxReadId is already seen (e.g. replayed on reconnect)
            if (maxReadId && story.id <= maxReadId) {
                return;
            }
            if (yield this.appPeersManager.isPeerRestricted(peerId)) {
                return;
            }
            if (yield this.appNotificationsManager.getPeerStoriesMuted(peerId)) {
                return;
            }
            const tab = yield this.appNotificationsManager.getNotificationTab(peerId);
            const port = MTProtoMessagePort.getInstance();
            port.invokeVoid('notificationBuild', {
                story: { peerId, storyId: story.id },
                accountNumber: this.getAccountNumber(),
                isOtherTabActive: tab ? !!tab.state.idleStartTime : true
            }, tab === null || tab === void 0 ? void 0 : tab.source);
        });
    }
    // * someone reacted to one of our own stories — unlike a new story, this is gated by the
    // * global reactions settings (account.getReactionsNotifySettings), not by the peer's mute
    notifyAboutStoryReaction(update) {
        return __awaiter(this, void 0, void 0, function* () {
            const { reaction, story_id: storyId } = update;
            if (reaction._ === 'reactionEmpty') { // * the reaction was removed
                return;
            }
            const peerId = this.appPeersManager.getPeerId(update.peer);
            if (peerId === this.appPeersManager.peerId) {
                return;
            }
            if (yield this.appPeersManager.isPeerRestricted(peerId)) {
                return;
            }
            const notifySettings = yield this.appNotificationsManager.getStoryReactionNotifySettings(peerId);
            if (!notifySettings) {
                return;
            }
            const tab = yield this.appNotificationsManager.getNotificationTab(peerId);
            const port = MTProtoMessagePort.getInstance();
            port.invokeVoid('notificationBuild', {
                storyReaction: { peerId, storyId, reaction, showPreview: notifySettings.showPreview },
                accountNumber: this.getAccountNumber(),
                isOtherTabActive: tab ? !!tab.state.idleStartTime : true
            }, tab === null || tab === void 0 ? void 0 : tab.source);
        });
    }
}
