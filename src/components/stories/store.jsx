import { createEffect, on, createMemo, batch, onCleanup, createContext, useContext } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import clamp from '@helpers/number/clamp';
import windowSize from '@helpers/windowSize';
import StoriesCacheType from '@appManagers/utils/stories/cacheType';
import insertStory from '@appManagers/utils/stories/insertStory';
import rootScope from '@lib/rootScope';
import { STORY_DURATION } from '@components/stories/viewer';
import createListenerSetter from '../../helpers/solid/createListenerSetter';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import findAndSplice from '@helpers/array/findAndSplice';
import forEachReverse from '@helpers/array/forEachReverse';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import untrackActions from '@helpers/solid/untrackActions';
const createPositions = (positions = new Map()) => {
    // const [positions, setPositions] = createStore({} as {[peerId: PeerId]: StoriesListPosition});
    const onPosition = ({ peerId, position }) => {
        if (!position) {
            positions.delete(peerId);
            // setPositions(peerId, reconcile(position));
        }
        else {
            positions.set(peerId, position);
            // setPositions(peerId,  position);
        }
    };
    return { positions, onPosition };
};
const { positions: globalPositions, onPosition } = createPositions();
rootScope.addEventListener('stories_position', onPosition);
export const createStoriesStore = (props) => {
    var _a;
    const getNearestStory = (next, loop, _offsetIndex, _offsetPeer, _offsetStoryIndex) => {
        // * these are resolved in the body, not as parameter defaults: the production minifier
        // * binds a closure variable read from a parameter default to the wrong symbol
        const offsetIndex = _offsetIndex !== null && _offsetIndex !== void 0 ? _offsetIndex : state.index;
        const offsetPeer = _offsetPeer !== null && _offsetPeer !== void 0 ? _offsetPeer : state.peers[offsetIndex];
        const offsetStoryIndex = _offsetStoryIndex !== null && _offsetStoryIndex !== void 0 ? _offsetStoryIndex : offsetPeer === null || offsetPeer === void 0 ? void 0 : offsetPeer.index;
        if (!offsetPeer) { // * the index doesn't address a peer (an empty or a rebuilt list)
            return;
        }
        const offset = next ? 1 : -1;
        const newStoryIndex = offsetStoryIndex + offset;
        const isPeerEnd = next ? newStoryIndex >= offsetPeer.stories.length : newStoryIndex < 0;
        const isLastPeer = next ? offsetIndex >= (state.peers.length - 1) : offsetIndex <= 0;
        if (!isPeerEnd) {
            return {
                peer: offsetPeer,
                index: newStoryIndex
            };
        }
        else if (!isLastPeer) {
            const newPeer = state.peers[offsetIndex + offset];
            return {
                peer: newPeer,
                index: newPeer.index
            };
        }
        else if (loop) {
            const newPeer = state.peers[next ? 0 : state.peers.length - 1];
            return {
                peer: newPeer,
                index: newPeer.index
            };
        }
    };
    const initialState = {
        index: props.index || 0,
        paused: true,
        ended: false,
        muted: true,
        loop: false,
        buffering: false,
        hideInterface: false,
        playAfterGesture: false,
        ready: !!props.peers,
        hasViewer: false,
        startTime: 0,
        get elapsedTime() {
            return state.elapsedTimeOnPause || Date.now() - state.startTime;
        },
        elapsedTimeOnPause: 0,
        storyDuration: 0,
        width: 0,
        height: 0,
        pinned: props.pinned,
        archive: props.archive,
        stealthMode: { _: 'storiesStealthMode' },
        peers: props.peers || [],
        get peer() {
            return state.peers[state.index];
        },
        getNearestStory,
        albumId: props.initialAlbumId,
        loaded: false,
        canEdit: false
    };
    let loadState;
    let loadPromise;
    let changeTimeout;
    // * plain closure state: a `Set` is not wrappable, so keeping it in the store only pretends to be reactive
    const freezedSorting = new Set();
    const albumCache = new Map();
    const [state, setState] = createStore(initialState);
    let disposed = false;
    onCleanup(() => {
        disposed = true;
        clearTimeout(changeTimeout);
    });
    const singlePeerId = props.peerId || (props.peers && props.peers[0].peerId);
    const currentListType = props.archive ? 'archive' : 'stories';
    const { positions, onPosition } = createPositions(new Map(globalPositions));
    const postponedPositions = [];
    const getPeerInitialIndex = (peer) => {
        const maxReadId = peer.maxReadId || 0;
        const unreadIndex = peer.stories.findIndex((storyItem) => storyItem.id > maxReadId);
        return Math.max(0, unreadIndex);
    };
    const getNearestStories = (next, count, loop) => {
        let nearestStory;
        const out = [];
        for (let i = 0; i < count; ++i) {
            nearestStory = state.getNearestStory(next, loop, (nearestStory === null || nearestStory === void 0 ? void 0 : nearestStory.peer) ? state.peers.indexOf(nearestStory.peer) : undefined, undefined, 
            // * walk on from the story just reached — the stored index doesn't move, so without this
            // * every iteration would return the very same story
            nearestStory === null || nearestStory === void 0 ? void 0 : nearestStory.index);
            if (!nearestStory) {
                break;
            }
            out.push(nearestStory);
        }
        return out;
    };
    const checkForNearestSkipped = () => {
        [
            ...getNearestStories(true, 3, false),
            ...getNearestStories(false, 3, false)
        ].forEach((params) => {
            const storyItem = params.peer.stories[params.index];
            if ((storyItem === null || storyItem === void 0 ? void 0 : storyItem._) === 'storyItemSkipped') {
                rootScope.managers.appStoriesManager.getStoryById(params.peer.peerId, storyItem.id);
            }
        });
    };
    const load = (reload = false) => {
        if (loadPromise && !reload)
            return loadPromise;
        const doLoad = () => {
            const { peerId, pinned, archive } = props;
            if (peerId) {
                if (pinned || archive) {
                    const { peer } = state;
                    const offsetId = (peer === null || peer === void 0 ? void 0 : peer.stories.length) && !reload ? peer.stories[peer.stories.length - 1].id : 0;
                    const loadCount = 30;
                    let promise;
                    let albumsPromise;
                    if (state.albumId !== undefined) {
                        promise = rootScope.managers.appStoriesManager.getAlbumStories(peerId, state.albumId, loadCount, offsetId);
                        albumsPromise = !offsetId ? rootScope.managers.appStoriesManager.getAlbums(peerId) : undefined;
                    }
                    else if (pinned) {
                        promise = rootScope.managers.appStoriesManager.getPinnedStories(peerId, loadCount, offsetId);
                        albumsPromise = !offsetId ? rootScope.managers.appStoriesManager.getAlbums(peerId) : undefined;
                    }
                    else {
                        promise = rootScope.managers.appStoriesManager.getStoriesArchive(peerId, loadCount, offsetId);
                    }
                    return Promise.all([promise, albumsPromise]).then(([{ count, stories: storyItems }, albums]) => {
                        var _a;
                        if (!offsetId && !reload) {
                            const peer = {
                                index: 0,
                                peerId,
                                stories: storyItems,
                                count,
                                albums
                            };
                            addPeers([peer]);
                            setState({ ready: true, loaded: storyItems.length < loadCount });
                        }
                        else {
                            batch(() => {
                                setState('peers', 0, 'stories', offsetId ? (stories) => [...stories, ...storyItems] : storyItems);
                                setState('peers', 0, 'count', count);
                                setState('loaded', storyItems.length < loadCount);
                            });
                        }
                        const loaded = state.loaded;
                        (_a = props.onLoad) === null || _a === void 0 ? void 0 : _a.call(props, loaded);
                        return loaded;
                    });
                }
                return rootScope.managers.appStoriesManager.getPeerStories(peerId).then((peerStories) => {
                    var _a;
                    addPeerStories([peerStories]);
                    setState('loaded', true);
                    (_a = props.onLoad) === null || _a === void 0 ? void 0 : _a.call(props, true);
                    return true;
                });
            }
            return rootScope.managers.appStoriesManager.getAllStories(loadState ? true : undefined, loadState, archive).then((storiesAllStories) => {
                var _a;
                const previousLoadState = loadState;
                loadState = storiesAllStories.state;
                // * now that the next page is actually fetched, a server that keeps `has_more` on an
                // * unchanged state must not spin us on the same page forever
                const loaded = !storiesAllStories.pFlags.has_more || loadState === previousLoadState;
                setState('loaded', loaded);
                addPeerStories(storiesAllStories.peer_stories);
                if (!loaded && !disposed) {
                    // pause(5000).then(load);
                    // * `load()` would hit the in-flight guard below and hand back this very promise — the next
                    // * page has to be forced, otherwise the list silently stops at the first one
                    load(true);
                }
                (_a = props.onLoad) === null || _a === void 0 ? void 0 : _a.call(props, loaded);
                return loaded;
            });
        };
        // * only the latest run may clear the guard: a forced reload starts while this one is still
        // * settling, and a blind reset would let a third call fire a parallel request
        const promise = loadPromise = doLoad().finally(() => {
            if (loadPromise === promise) {
                loadPromise = undefined;
            }
        });
        return promise;
    };
    const actions = {
        set: (params) => {
            var _a;
            if (!params) {
                setState({ ended: true });
                return;
            }
            // * the caller can hold a peer that's no longer in the list, so fall back to looking it up by id
            let peerIndex = state.peers.indexOf(params.peer);
            if (peerIndex === -1) {
                peerIndex = getPeerIndex((_a = params.peer) === null || _a === void 0 ? void 0 : _a.peerId);
            }
            if (peerIndex === -1) { // * never write a missing peer into `index`: `state.peer` would become undefined
                return;
            }
            // actions.stop(); // ! was working
            if (params.index !== undefined) {
                setState('peers', peerIndex, 'index', params.index);
            }
            actions.stop();
            if (state.peer !== params.peer) {
                setState({ index: peerIndex });
            }
            // actions.stop(); // ! doesn't work when animations are disabled
            // setTimeout(() => {
            checkForNearestSkipped();
            // }, 1e3);
        },
        pause: (hideInterface) => {
            setState({ paused: true, playAfterGesture: !!hideInterface && !state.paused });
            actions.toggleInterface(hideInterface);
        },
        play: (storyDuration = state.storyDuration) => {
            if (state.buffering || !state.hasViewer) {
                return;
            }
            setState({ paused: false, storyDuration });
            actions.toggleInterface(false);
        },
        stop: () => {
            // clearTimeout(changeTimeout);
            actions.pause();
            setState({ startTime: 0, elapsedTimeOnPause: 0 });
        },
        restart: () => {
            setState({ buffering: false });
            actions.stop();
            actions.play();
        },
        toggle: (play = state.paused) => {
            if (play) {
                actions.play();
            }
            else {
                actions.pause();
            }
        },
        previous: () => actions.goToNearestStory(false),
        next: () => actions.goToNearestStory(true),
        goToNearestStorySafe: (next) => {
            if (next) {
                actions.next();
                return;
            }
            const story = state.getNearestStory(next);
            if (!story || (state.storyDuration !== STORY_DURATION && (state.elapsedTime / state.storyDuration) > 0.5)) {
                actions.restart();
            }
            else {
                actions.set(story);
            }
        },
        goToNearestStory: (next) => {
            const story = state.getNearestStory(next);
            actions.set(story);
        },
        viewerReady: (ready) => {
            setState({ hasViewer: ready, ended: false });
        },
        resetIndexes: () => {
            setState('peers', {}, (peer) => {
                return { index: getPeerInitialIndex(peer) };
            });
        },
        toggleMute: () => {
            setState({ muted: !state.muted });
        },
        toggleInterface: (hide) => {
            setState({ hideInterface: hide });
        },
        toggleSorting: (type, freeze) => {
            if (freeze)
                freezedSorting.add(type);
            else {
                freezedSorting.delete(type);
                if (!freezedSorting.size) {
                    postponedPositions.splice(0, Infinity).forEach((data) => onStoriesPosition(data, true));
                }
                else if (type === 'viewer') {
                    forEachReverse(postponedPositions, (data, idx) => {
                        if (data.position && data.position.type !== currentListType) {
                            postponedPositions.splice(idx, 1);
                            onStoriesPosition(data, true);
                        }
                    });
                }
            }
        },
        load,
        setBuffering: (buffering) => {
            setState({ buffering });
        },
        setLoop: (loop) => {
            setState({ loop });
        },
        setAlbumId: (albumId) => {
            var _a;
            if (state.albumId === albumId)
                return;
            // save current album's data to cache
            const peer = state.peers[0];
            if ((_a = peer === null || peer === void 0 ? void 0 : peer.stories) === null || _a === void 0 ? void 0 : _a.length) {
                albumCache.set(state.albumId, { stories: peer.stories.slice(), loaded: state.loaded, count: peer.count });
            }
            // restore from cache if available
            const cached = albumCache.get(albumId);
            if (cached) {
                batch(() => {
                    setState('albumId', albumId);
                    setState('peers', 0, 'stories', cached.stories);
                    setState('peers', 0, 'count', cached.count);
                    setState('loaded', cached.loaded);
                });
            }
            else {
                batch(() => {
                    setState('albumId', albumId);
                    setState('peers', 0, 'stories', []);
                    setState('loaded', false);
                });
                load(true);
            }
        },
        handleSwipe: (xDiff, setAlbumOverride) => {
            var _a;
            const albums = (_a = state.peers[0]) === null || _a === void 0 ? void 0 : _a.albums;
            if (!(albums === null || albums === void 0 ? void 0 : albums.length))
                return false;
            const direction = xDiff > 0 ? 1 : -1;
            const currentAlbumId = state.albumId;
            const currentIndex = currentAlbumId === undefined ? -1 :
                albums.findIndex((a) => a.album_id === currentAlbumId);
            const newIndex = currentIndex + direction;
            if (newIndex < -1 || newIndex >= albums.length)
                return false;
            const newAlbumId = newIndex === -1 ? undefined : albums[newIndex].album_id;
            (setAlbumOverride !== null && setAlbumOverride !== void 0 ? setAlbumOverride : actions.setAlbumId)(newAlbumId);
            return true;
        }
    };
    untrackActions(actions);
    const setChangeTimeout = () => {
        clearTimeout(changeTimeout);
        changeTimeout = window.setTimeout(() => {
            if (state.loop) {
                actions.restart();
            }
            else {
                actions.next();
            }
        }, state.storyDuration - state.elapsedTimeOnPause);
        setState({ startTime: Date.now() - state.elapsedTimeOnPause });
    };
    createEffect(// * on pause or buffering
    on(createMemo(() => state.paused || state.buffering), (paused) => {
        if (paused) {
            clearTimeout(changeTimeout);
            setState({ elapsedTimeOnPause: Date.now() - state.startTime });
        }
        else {
            setChangeTimeout();
        }
    }, { defer: true }));
    const listenerSetter = createListenerSetter();
    // * size section
    const calculateStoryHeight = () => {
        return windowSize.height - 48 - 8 - 8 * 2 - 8;
    };
    const calculateStoryWidth = (height = calculateStoryHeight()) => {
        const ratio = 9 / 16;
        return Math.min(windowSize.width, height * ratio);
    };
    const calculateSize = () => {
        const height = calculateStoryHeight();
        return { width: calculateStoryWidth(height), height };
    };
    const onResize = () => {
        setState(calculateSize());
    };
    createEffect(onResize);
    // * size section end
    const getPeerIndex = (peerId, peers = state.peers) => {
        return peers.findIndex((peer) => peer.peerId === peerId);
    };
    const userStoriesToPeer = (peerStories) => {
        const peer = {
            // index: 0,
            peerId: getPeerId(peerStories.peer),
            stories: peerStories.stories,
            maxReadId: peerStories.max_read_id,
            count: peerStories.stories.length
        };
        peer.index = getPeerInitialIndex(peer);
        return peer;
    };
    const addPeers = (addPeers) => {
        var _a;
        const modifyIndexes = [];
        let modifyCurrentIndex = state.index;
        const peers = state.peers.slice();
        const currentPeerId = (_a = state.peer) === null || _a === void 0 ? void 0 : _a.peerId;
        const currentIndex = getPeerIndex(currentPeerId, peers);
        for (const peer of addPeers) {
            // const sortIndex = positions.get(peer.peerId).index;
            // if(!sortIndex) {
            //   continue;
            // }
            // * looked up on every iteration: inserting a peer splices `peers`, so positions taken
            // * before the loop go stale and would overwrite an unrelated peer
            const previousPeerIdx = getPeerIndex(peer.peerId, peers);
            const previousPeer = peers[previousPeerIdx];
            const newIndex = clamp((previousPeer === null || previousPeer === void 0 ? void 0 : previousPeer.index) || getPeerInitialIndex(peer), 0, peer.stories.length - 1);
            if (peer.index !== newIndex) {
                modifyIndexes.push({ peerId: peer.peerId, index: newIndex });
                // peer.index = newIndex;
            }
            if (previousPeerIdx !== -1) {
                peers[previousPeerIdx] = peer;
            }
            insertInDescendSortedArray(peers, peer, (peer) => {
                var _a;
                const position = positions.get(peer.peerId);
                return (_a = position === null || position === void 0 ? void 0 : position.index) !== null && _a !== void 0 ? _a : 0;
            }, previousPeerIdx);
        }
        if (currentIndex !== -1) {
            const newCurrentIndex = getPeerIndex(currentPeerId, peers);
            if (newCurrentIndex !== currentIndex) {
                modifyCurrentIndex = newCurrentIndex;
            }
        }
        batch(() => {
            setState('peers', reconcile(peers, { key: 'peerId', merge: true }));
            setState({
                // peers,
                // * the current peer can drop out of the list entirely — same invariant as `deletePeer`,
                // * `index` must never point outside it or `state.peer` reads undefined
                index: clamp(modifyCurrentIndex, 0, Math.max(peers.length - 1, 0))
            });
            for (const { peerId, index } of modifyIndexes) {
                const peerIndex = getPeerIndex(peerId, peers);
                setState('peers', peerIndex, 'index', index);
            }
        });
    };
    const canAddPeer = (peerId) => {
        if (singlePeerId) {
            return singlePeerId === peerId;
        }
        const position = positions.get(peerId);
        if (!position) {
            return false;
        }
        return position.type === currentListType;
    };
    const addPeerStories = (peerStories) => {
        const peers = peerStories.map(userStoriesToPeer);
        addPeers(peers);
        setState({ ready: true });
    };
    const deletePeer = (peerId, peerIndex = getPeerIndex(peerId)) => {
        if (peerIndex === -1) {
            return;
        }
        const isActive = state.index === peerIndex;
        batch(() => {
            const newPeers = state.peers.slice();
            newPeers.splice(peerIndex, 1);
            const newIndex = state.index > peerIndex ? state.index - 1 : state.index;
            setState(Object.assign({ peers: newPeers, 
                // * always clamped into the list: an index past the end leaves `state.peer` undefined
                index: clamp(newIndex, 0, Math.max(newPeers.length - 1, 0)) }, (newPeers.length && newIndex < newPeers.length ? {} : { ended: true })));
            if (isActive) {
                actions.restart();
            }
        });
    };
    // * keeps a peer's `index` on the same story after the list around it shifted. An insert AT the
    // * current index pushes that story down, a delete AT it does not — the next story takes the slot
    const shiftStoryIndex = (peerIndex, at, offset) => {
        const peer = state.peers[peerIndex];
        const index = peer === null || peer === void 0 ? void 0 : peer.index;
        if (index === undefined || (offset > 0 ? at > index : at >= index)) {
            return;
        }
        setState('peers', peerIndex, 'index', clamp(index + offset, 0, Math.max(peer.stories.length - 1, 0)));
    };
    const isStoryInAlbum = (story, albumId) => {
        var _a;
        return albumId === undefined || story._ === 'storyItem' && !!((_a = story.albums) === null || _a === void 0 ? void 0 : _a.includes(albumId));
    };
    let snapshotGeneration = 0;
    const syncManagerSnapshot = (albumId, active) => {
        if (singlePeerId === undefined) {
            return;
        }
        // * only writes into the store need ordering — cache-only syncs land in their own album entry
        const generation = active ? ++snapshotGeneration : undefined;
        const promise = albumId === undefined ?
            rootScope.managers.appStoriesManager.getPinnedStoriesCacheSnapshot(singlePeerId) :
            rootScope.managers.appStoriesManager.getAlbumStoriesCacheSnapshot(singlePeerId, albumId);
        promise.then((snapshot) => {
            var _a, _b, _c, _d;
            if (disposed) {
                return;
            }
            if (active) {
                // * a newer sync (or an album switch) started meanwhile — its result is the current one
                if (generation !== snapshotGeneration || state.albumId !== albumId) {
                    return;
                }
                const currentStoryId = (_c = (_a = state.peers[0]) === null || _a === void 0 ? void 0 : _a.stories[((_b = state.peers[0]) === null || _b === void 0 ? void 0 : _b.index) || 0]) === null || _c === void 0 ? void 0 : _c.id;
                const preservedIndex = currentStoryId === undefined ? -1 : snapshot.stories.findIndex((story) => story.id === currentStoryId);
                const nextIndex = preservedIndex !== -1 ?
                    preservedIndex :
                    Math.min(((_d = state.peers[0]) === null || _d === void 0 ? void 0 : _d.index) || 0, Math.max(0, snapshot.stories.length - 1));
                batch(() => {
                    setState('peers', 0, 'stories', reconcile(snapshot.stories, { key: 'id', merge: true }));
                    setState('peers', 0, 'count', snapshot.count);
                    setState('peers', 0, 'index', nextIndex);
                    setState('loaded', snapshot.loaded);
                    setState({ ended: !snapshot.stories.length });
                });
            }
            else {
                albumCache.set(albumId, {
                    stories: snapshot.stories.slice(),
                    loaded: snapshot.loaded,
                    count: snapshot.count
                });
            }
        });
    };
    const shouldRefreshAlbumSnapshot = (albumId, storyId, story) => {
        var _a;
        return ((_a = albumCache.get(albumId)) === null || _a === void 0 ? void 0 : _a.stories.some((item) => item.id === storyId)) || !!(story && isStoryInAlbum(story, albumId));
    };
    const syncPinnedAlbumsFromManager = (peerId, storyId, story) => {
        var _a, _b;
        if (!singlePeerId || !props.pinned || peerId !== singlePeerId) {
            return false;
        }
        const isActivePeer = ((_a = state.peers[0]) === null || _a === void 0 ? void 0 : _a.peerId) === peerId;
        if (albumCache.has(undefined)) {
            syncManagerSnapshot(undefined, false);
        }
        if (isActivePeer) {
            if (state.albumId === undefined) {
                syncManagerSnapshot(undefined, true);
            }
            else if (((_b = state.peers[0]) === null || _b === void 0 ? void 0 : _b.stories.some((item) => item.id === storyId)) ||
                !!(story && isStoryInAlbum(story, state.albumId))) {
                syncManagerSnapshot(state.albumId, true);
            }
        }
        for (const albumId of albumCache.keys()) {
            if (albumId === undefined || albumId === state.albumId) {
                continue;
            }
            if (shouldRefreshAlbumSnapshot(albumId, storyId, story)) {
                syncManagerSnapshot(albumId, false);
            }
        }
        return isActivePeer;
    };
    // * updates section
    const onStoryUpdate = ({ peerId, story, modifiedPinned, modifiedArchive, modifiedPinnedToTop }) => {
        const peerIndex = getPeerIndex(peerId);
        if (peerIndex === -1) {
            return;
        }
        if (syncPinnedAlbumsFromManager(peerId, story.id, story)) {
            return;
        }
        const peer = state.peers[peerIndex];
        const storyIndex = peer.stories.findIndex((s) => s.id === story.id);
        if (props.pinned && modifiedPinned) {
            if (!story.pFlags.pinned) {
                onStoryDeleted({ peerId, id: story.id });
            }
            else {
                onStoryNew({ peerId, story, cacheType: StoriesCacheType.Pinned, maxReadId: peer.maxReadId });
            }
            return;
        }
        // * change position of story
        if (props.pinned && modifiedPinnedToTop) {
            const pinnedIndex = story.pinnedIndex;
            if ( // * if story is unpinned and it should be far far away
            pinnedIndex === undefined &&
                !!peer.stories.length &&
                story.id < peer.stories[peer.stories.length - 1].id &&
                !state.loaded) {
                onStoryDeleted({ peerId, id: story.id });
                return;
            }
            if (storyIndex === -1) {
                onStoryNew({ peerId, story, cacheType: StoriesCacheType.Pinned, maxReadId: peer.maxReadId });
            }
            else {
                setState('peers', peerIndex, 'stories', reconcile(((stories) => {
                    stories = stories.slice();
                    stories.splice(storyIndex, 1);
                    insertStory(stories, story, false, StoriesCacheType.Pinned);
                    return stories;
                })(peer.stories), { key: 'id', merge: true }));
            }
            return;
        }
        if (storyIndex === -1) {
            if (props.archive && singlePeerId && modifiedArchive) {
                onStoryNew({ peerId, story, cacheType: StoriesCacheType.Archive, maxReadId: peer.maxReadId });
            }
            return;
        }
        setState('peers', peerIndex, 'stories', storyIndex, reconcile(story));
    };
    const onStoriesStories = (peerStories) => {
        const peerId = getPeerId(peerStories.peer);
        if (!canAddPeer(peerId)) {
            return;
        }
        addPeerStories([peerStories]);
    };
    const onStoryNew = ({ peerId, story, cacheType, maxReadId }) => {
        var _a;
        if (!canAddPeer(peerId)) {
            return;
        }
        if (props.pinned && !((_a = story.pFlags) === null || _a === void 0 ? void 0 : _a.pinned)) {
            return;
        }
        if (syncPinnedAlbumsFromManager(peerId, story.id, story)) {
            return;
        }
        const peerIndex = getPeerIndex(peerId);
        if (peerIndex === -1) {
            const peer = {
                peerId,
                stories: [story],
                maxReadId,
                count: 1
            };
            peer.index = getPeerInitialIndex(peer);
            addPeers([peer]);
            return;
        }
        const peer = state.peers[peerIndex];
        const stories = peer.stories;
        const storyIndex = stories.findIndex((s) => s.id === story.id);
        if (storyIndex !== -1) {
            setState('peers', peerIndex, 'stories', storyIndex, story);
            return;
        }
        batch(() => {
            let insertedAt;
            setState('peers', peerIndex, 'stories', (stories) => {
                stories = stories.slice();
                insertedAt = insertStory(stories, story, false, cacheType);
                return stories;
            });
            setState('peers', peerIndex, 'count', (count) => count + 1);
            shiftStoryIndex(peerIndex, insertedAt, 1);
        });
    };
    const onStoryDeleted = ({ peerId, id }) => {
        if (syncPinnedAlbumsFromManager(peerId, id)) {
            return;
        }
        const peerIndex = getPeerIndex(peerId);
        if (peerIndex === -1) {
            return;
        }
        const peer = state.peers[peerIndex];
        const stories = peer.stories;
        const storyIndex = stories.findIndex((s) => s.id === id);
        if (storyIndex === -1) {
            return;
        }
        if (stories.length === 1) {
            deletePeer(peerId, peerIndex);
            return;
        }
        batch(() => {
            if (state.peer === peer && peer.index === storyIndex) {
                actions.next();
            }
            setState('peers', peerIndex, 'stories', (stories) => {
                stories = stories.slice();
                stories.splice(storyIndex, 1);
                return stories;
            });
            setState('peers', peerIndex, 'count', (count) => count - 1);
            shiftStoryIndex(peerIndex, storyIndex, -1);
        });
    };
    const onStoriesRead = ({ peerId, maxReadId }) => {
        const peerIndex = getPeerIndex(peerId);
        if (peerIndex === -1) {
            return;
        }
        setState('peers', peerIndex, 'maxReadId', maxReadId);
    };
    // const onUserStoriesHidden = ({userId, hidden}: BroadcastEvents['user_stories_hidden']) => {
    //   const peerId = userId.toPeerId(false);
    //   const peerIndex = getPeerIndex(peerId);
    //   if(peerIndex === -1) {
    //     return;
    //   }
    //   if((props.archive && !hidden) || (!props.archive && hidden)) {
    //     deletePeer(peerId);
    //   }
    // };
    const onStoriesPosition = (data, ignoreFreezed) => {
        const { peerId, position } = data;
        if (freezedSorting.size && !ignoreFreezed) {
            const previousPosition = positions.get(peerId);
            if ((previousPosition === null || previousPosition === void 0 ? void 0 : previousPosition.type) === (position === null || position === void 0 ? void 0 : position.type) || (state.hasViewer && previousPosition && position)) {
                findAndSplice(postponedPositions, (data) => data.peerId === peerId);
                postponedPositions.push(data);
                return;
            }
        }
        onPosition(data);
        if (!canAddPeer(peerId)) {
            deletePeer(peerId);
            return;
        }
        const peer = state.peers.find((p) => p.peerId === peerId);
        if (!peer) {
            return;
        }
        addPeers([peer]);
    };
    const onStealthMode = (data) => {
        setState('stealthMode', reconcile(data));
    };
    listenerSetter.add(rootScope)('story_update', onStoryUpdate);
    listenerSetter.add(rootScope)('story_deleted', onStoryDeleted);
    if (!props.archive && !props.pinned) {
        listenerSetter.add(rootScope)('story_expired', onStoryDeleted);
    }
    if (!props.singleStory) {
        listenerSetter.add(rootScope)('story_new', onStoryNew);
    }
    if (!singlePeerId || props.needUpdates) {
        listenerSetter.add(rootScope)('stories_stories', onStoriesStories);
        listenerSetter.add(rootScope)('stories_read', onStoriesRead);
        // listenerSetter.add(rootScope)('user_stories_hidden', onUserStoriesHidden);
        listenerSetter.add(rootScope)('stories_position', onStoriesPosition);
    }
    listenerSetter.add(rootScope)('stories_stealth_mode', onStealthMode);
    if (singlePeerId && props.pinned) {
        listenerSetter.add(rootScope)('story_album_created', ({ peerId, albums }) => {
            if (peerId !== singlePeerId)
                return;
            setState('peers', 0, 'albums', albums);
        });
        listenerSetter.add(rootScope)('story_album_deleted', ({ peerId, albumId, albums }) => {
            if (peerId !== singlePeerId)
                return;
            albumCache.delete(albumId);
            if (state.albumId === albumId) {
                if (albumCache.has(undefined)) {
                    syncManagerSnapshot(undefined, false);
                }
                actions.setAlbumId(undefined);
                albumCache.delete(albumId);
            }
            setState('peers', 0, 'albums', albums);
        });
        listenerSetter.add(rootScope)('story_album_updated', ({ peerId, albumId, albums }) => {
            if (peerId !== singlePeerId)
                return;
            setState('peers', 0, 'albums', albums);
            if (albumCache.has(undefined)) {
                syncManagerSnapshot(undefined, false);
            }
            if (state.albumId === albumId) {
                syncManagerSnapshot(albumId, true);
            }
            else if (albumCache.has(albumId)) {
                syncManagerSnapshot(albumId, false);
            }
        });
    }
    // * updates section end
    if (!props.manualLoad) {
        if (!state.ready) {
            actions.load();
        }
        else if (((_a = state.peer) === null || _a === void 0 ? void 0 : _a.index) === undefined) { // * `props.index` can point past `props.peers`
            actions.resetIndexes();
        }
    }
    rootScope.managers.appStoriesManager.getStealthMode().then((data) => {
        if (!disposed) {
            onStealthMode(data);
        }
    });
    if (singlePeerId) {
        if (singlePeerId === rootScope.myId) {
            setState({ canEdit: true });
        }
        else if (singlePeerId.isAnyChat()) {
            rootScope.managers.appChatsManager.hasRights(singlePeerId.toChatId(), 'edit_stories').then((canEdit) => {
                if (!disposed) {
                    setState({ canEdit });
                }
            });
        }
    }
    return [state, actions];
};
// const storiesStore = createStoriesStore();
export const StoriesContext = createContext( /* storiesStore */);
export const StoriesProvider = (props) => {
    return (<StoriesContext.Provider value={createStoriesStore(props)}>
      {props.children}
    </StoriesContext.Provider>);
};
export const useStories = () => useContext(StoriesContext);
