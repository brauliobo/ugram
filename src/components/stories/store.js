import {getPeerDisplayName} from '@helpers/peerDisplayName';
import backend, {BACKEND_EVENTS} from '@backend';

export const STORY_DURATION = 5000;

const globalPositions = new Map();
let positionsBound = false;

function bindPositions() {
  if(positionsBound)
    return;
  positionsBound = true;
  backend.events.on(BACKEND_EVENTS.STORIES_POSITION, ({peerId, position}) => {
    if(position)
      globalPositions.set(peerId, position);
    else
      globalPositions.delete(peerId);
  });
}

function toPeerView(peer, prevIndex) {
  const stories = Array.isArray(peer?.stories) ? peer.stories.slice() : [];
  const view = {
    ...peer,
    title: getPeerDisplayName(backend.peers.peek(peer.peerId)),
    stories
  };
  view.index = prevIndex !== undefined ? prevIndex : (peer.index ?? getInitialIndex(view));
  return view;
}

function createState(props) {
  const state = {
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
    elapsedTimeOnPause: 0,
    storyDuration: 0,
    width: 0,
    height: 0,
    pinned: props.pinned,
    archive: props.archive,
    stealthMode: {},
    peers: props.peers ? props.peers.map((peer) => toPeerView(peer)) : [],
    albumId: props.initialAlbumId,
    loaded: false,
    canEdit: false,
    positions: new Map(globalPositions)
  };
  Object.defineProperty(state, 'peer', {get: () => state.peers[state.index]});
  Object.defineProperty(state, 'elapsedTime', {get: () => state.elapsedTimeOnPause || Date.now() - state.startTime});
  return state;
}

function getInitialIndex(peer) {
  const maxReadId = peer.maxReadId || 0;
  const unreadIndex = peer.stories?.findIndex(story => story.id > maxReadId) ?? -1;
  return Math.max(0, unreadIndex);
}

function nearest(state, next, loop, offsetIndex = state.index, offsetPeer = state.peers[offsetIndex], offsetStoryIndex = offsetPeer?.index) {
  if(!offsetPeer)
    return;
  const direction = next ? 1 : -1;
  const storyIndex = offsetStoryIndex + direction;
  const peerEnd = next ? storyIndex >= offsetPeer.stories.length : storyIndex < 0;
  const lastPeer = next ? offsetIndex >= state.peers.length - 1 : offsetIndex <= 0;
  if(!peerEnd)
    return {peer: offsetPeer, index: storyIndex};
  if(lastPeer && !loop)
    return;
  const peer = state.peers[next ? 0 : state.peers.length - 1];
  return lastPeer ? {peer, index: peer.index} : {peer: state.peers[offsetIndex + direction], index: state.peers[offsetIndex + direction].index};
}

export function createStoriesStore(props = {}) {
  bindPositions();
  const state = createState(props);
  const listeners = new Set();
  const cleanups = [];
  let disposed = false;
  let loadPromise;
  let loadState;
  let loading = false;

  const emit = () => {
    if(disposed)
      return;
    listeners.forEach(listener => listener(state));
  };
  const addPeers = peers => {
    for(const peer of peers) {
      const existingIdx = state.peers.findIndex(item => item.peerId === peer.peerId);
      if(existingIdx !== -1) {
        state.peers[existingIdx] = toPeerView(peer, state.peers[existingIdx].index);
        continue;
      }
      state.peers.push(toPeerView(peer));
    }
    state.peers.sort((left, right) => (left.peerId > right.peerId ? 1 : -1));
  };
  const getPeerIndex = peerId => state.peers.findIndex(peer => peer.peerId === peerId);
  const getNearestStories = (next, count, loop) => {
    const result = [];
    let current;
    for(let i = 0; i < count; ++i) {
      current = nearest(state, next, loop, current?.peer ? state.peers.indexOf(current.peer) : undefined, current?.peer, current?.index);
      if(!current)
        break;
      result.push(current);
    }
    return result;
  };
  const load = async(reload = false) => {
    if(loadPromise && !reload)
      return loadPromise;
    const run = async() => {
      loading = true;
      emit();
      const peerId = props.peerId;
      try {
        if(peerId) {
          const peer = props.pinned || props.archive ?
            await (state.albumId !== undefined ? backend.stories.getAlbumStories(peerId, state.albumId, 30, 0) : props.pinned ? backend.stories.getPinnedStories({peerId, limit: 30, offsetId: 0}) : backend.stories.getStoriesArchive({peerId, limit: 30, offsetId: 0})) :
            await backend.stories.getPeerStories(peerId);
          if(peer?.stories)
            addPeers([{...peer, peerId, index: getInitialIndex(peer)}]);
          state.ready = true;
          state.loaded = true;
        }
        else {
          const previousLoadState = loadState;
          const result = await backend.stories.getAllStories({next: reload ? true : undefined, state: loadState, hidden: props.archive});
          loadState = result.state;
          addPeers(result.peers);
          state.ready = true;
          state.loaded = !result.hasMore || loadState === previousLoadState;
        }
        props.onLoad?.(state.loaded);
        return state.loaded;
      }
      finally {
        loading = false;
        emit();
      }
    };
    loadPromise = run().finally(() => {
      loadPromise = undefined;
    });
    return loadPromise;
  };
  const actions = {
    set(params) {
      if(!params) {
        state.ended = true;
      }
      else {
        const index = getPeerIndex(params.peer.peerId);
        if(index !== -1) {
          state.index = index;
          if(params.index !== undefined)
            state.peers[index].index = params.index;
        }
      }
      emit();
    },
    pause(hideInterface) {
      const wasPaused = state.paused;
      state.paused = true;
      state.playAfterGesture = !!hideInterface && !wasPaused;
      if(hideInterface !== undefined)
        state.hideInterface = hideInterface;
      emit();
    },
    play(duration = state.storyDuration) {
      if(state.buffering || !state.hasViewer)
        return;
      state.paused = false;
      state.storyDuration = duration;
      state.startTime = Date.now();
      state.hideInterface = false;
      emit();
    },
    stop() {
      actions.pause();
      state.startTime = 0;
      state.elapsedTimeOnPause = 0;
    },
    restart() {
      state.buffering = false;
      actions.stop();
      actions.play();
    },
    toggle(play = state.paused) {
      play ? actions.play() : actions.pause();
    },
    previous() { actions.goToNearestStory(false); },
    next() { actions.goToNearestStory(true); },
    goToNearestStory(next) {
      const target = nearest(state, next, state.loop);
      if(target)
        actions.set(target);
    },
    viewerReady(ready) {
      state.hasViewer = ready;
      state.ended = false;
      emit();
    },
    resetIndexes() {
      state.peers.forEach(peer => peer.index = getInitialIndex(peer));
      emit();
    },
    toggleMute() {
      state.muted = !state.muted;
      emit();
    },
    toggleInterface(hide) {
      state.hideInterface = hide;
      emit();
    },
    toggleSorting(type, freeze) {
      state.positions.set(type, freeze);
    },
    load,
    getNearestStory: (next, loop) => nearest(state, next, loop),
    getNearestStories,
    getPeerIndex,
    positions: state.positions
  };
  const onUpdate = ({peerId, story}) => {
    const index = getPeerIndex(peerId);
    if(index === -1) return;
    const peer = state.peers[index];
    const stories = peer.stories.slice();
    const item = stories.findIndex(entry => entry.id === story.id);
    if(item === -1) return;
    stories[item] = story;
    state.peers[index] = {...peer, stories};
    emit();
  };
  const onNew = ({peerId, story, maxReadId}) => {
    const index = getPeerIndex(peerId);
    const peer = state.peers[index];
    if(peer)
      state.peers[index] = {...peer, stories: [...peer.stories, story]};
    else if(!props.peerId || props.peerId === peerId)
      addPeers([{peerId, maxReadId, stories: [story]}]);
    emit();
  };
  const onDelete = ({peerId, id}) => {
    const index = getPeerIndex(peerId);
    if(index === -1) return;
    const peer = state.peers[index];
    const stories = peer.stories.filter(story => story.id !== id);
    if(stories.length)
      state.peers[index] = {...peer, stories};
    else
      state.peers.splice(index, 1);
    emit();
  };
  const onRead = ({peerId, maxReadId}) => {
    const index = getPeerIndex(peerId);
    if(index === -1) return;
    state.peers[index] = {...state.peers[index], maxReadId};
    emit();
  };
  cleanups.push(
    backend.events.on(BACKEND_EVENTS.STORY_NEW, onNew),
    backend.events.on(BACKEND_EVENTS.STORY_UPDATE, onUpdate),
    backend.events.on(BACKEND_EVENTS.STORY_DELETED, onDelete),
    backend.events.on(BACKEND_EVENTS.STORIES_READ, onRead)
  );
  const store = {
    state,
    actions,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    dispose() {
      if(disposed)
        return;
      disposed = true;
      cleanups.splice(0).forEach(cleanup => cleanup());
      listeners.clear();
    }
  };
  return store;
}

export const StoriesContext = {id: 'stories'};
export const StoriesProvider = props => props.children;
export const useStories = () => {
  throw new Error('useStories is only available through a native story controller');
};
