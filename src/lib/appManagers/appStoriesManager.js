import forEachReverse from '@helpers/array/forEachReverse';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import assumeType from '@helpers/assumeType';
import callbackify from '@helpers/callbackify';
import deferredPromise from '@helpers/cancellablePromise';
import deepEqual from '@helpers/object/deepEqual';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import pause from '@helpers/schedulers/pause';
import tsNow from '@helpers/tsNow';
import applyMixins from '@helpers/applyMixins';
import {SERVICE_PEER_ID, TEST_NO_STORIES} from '@appManagers/constants';
import {AppManager} from '@appManagers/manager';
import StoriesCacheType from '@appManagers/utils/stories/cacheType';
import insertStory from '@appManagers/utils/stories/insertStory';
import {StoriesPublishingMixin} from '@appManagers/stories/publishing';
import {StoriesAlbumsMixin} from '@appManagers/stories/albums';
import {StoriesViewsAndInteractionsMixin} from '@appManagers/stories/viewsAndInteractions';

const TEST_SKIPPED = false;
const TEST_EXPIRING = 0;
export default class AppStoriesManager extends AppManager {
    constructor() {
        super(...arguments);
        this.clear = (init) => {
            clearTimeout(this.hiddenStoriesTimer);
            this.hiddenStoriesTimer = undefined;
            this.cache = {};
            this.lists = {
                stories: [],
                archive: []
            };
            this.expiring = [];
            this.chatsToSend = undefined;
            this.chatsToSendPromise = undefined;
            this.storySendAvailability = new Map();
            this.storySendAvailabilityPromises = new Map();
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
            this.invalidateChatsToSend();
            this.onSubscriptionUpdate(userId.toPeerId(false));
        });
        this.rootScope.addEventListener('chat_participation', ({ chatId }) => {
            this.invalidateChatsToSend();
            this.onSubscriptionUpdate(chatId.toPeerId(true));
        });
        this.rootScope.addEventListener('chat_update', this.invalidateChatsToSend);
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
            clearTimeout(this.hiddenStoriesTimer);
            this.hiddenStoriesTimer = setTimeout(() => {
                this.hiddenStoriesTimer = undefined;
                if (this.apiManager.loggingOut) {
                    return;
                }
                this.getAllStories(false, undefined, true).catch((err) => {
                    if (err?.type !== 'AUTH_KEY_UNREGISTERED') {
                        throw err;
                    }
                });
            }, 2e3);
        });
        setInterval(() => {
            if(this.expiring.length) {
                this.checkExpired();
            }
        }, 30e3);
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
    getPinnedStoriesCacheSnapshot(peerId) {
        var _a;
        const cache = this.getPeerStoriesCache(peerId);
        return {
            stories: cache.pinnedStories.map((storyId) => cache.storiesMap.get(storyId)).filter(Boolean),
            count: (_a = cache.pinnedCount) !== null && _a !== void 0 ? _a : cache.pinnedStories.length,
            loaded: !!cache.pinnedLoadedAll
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
        return Promise.all(peerIds.map(async(peerId) => {
            return ({
                peerId,
                segments: await this.getPeerStoriesSegments(peerId)
            });
        }));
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
    getByIds({peerId, storyIds, force}) {
        return Promise.all(storyIds.map((id) => this.getStoryById(peerId, id, force)));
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
    }
    isStoryExpired(story) {
        return story.expire_date <= tsNow(true);
    }
}

applyMixins(AppStoriesManager, [
  StoriesPublishingMixin,
  StoriesAlbumsMixin,
  StoriesViewsAndInteractionsMixin
]);
