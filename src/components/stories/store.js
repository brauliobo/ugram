import {toastNew} from '@components/toast';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import backend, {BACKEND_EVENTS} from '@backend';

export function createStoriesStore(hidden = false) {
  const positions = new Map();
  const state = {peers: [], ready: false};
  const listeners = new Set();
  const peers = new Map();
  let disposed = false;

  function publish() {
    state.peers = [...peers.values()].sort((left, right) => left.peerId > right.peerId ? 1 : -1);
    listeners.forEach(listener => listener(state));
  }

  function addPeer({peerId, stories, maxReadId}) {
    const title = getPeerDisplayName(backend.peers.peek(peerId));
    peers.set(peerId, {peerId, stories, maxReadId, title});
  }

  function onNew({peerId, story, maxReadId}) {
    if(!!positions.get(peerId) !== hidden) return;
    const peer = peers.get(peerId);
    if(peer?.stories.some(item => item.id === story.id)) return;
    if(peer)
      peers.set(peerId, {...peer, stories: [...peer.stories, story]});
    else
      addPeer({peerId, stories: [story], maxReadId});
    publish();
  }

  function onUpdate({peerId, story}) {
    const peer = peers.get(peerId);
    if(!peer) return;
    const index = peer.stories.findIndex(item => item.id === story.id);
    if(index === -1) return;
    const stories = peer.stories.slice();
    stories[index] = story;
    peers.set(peerId, {...peer, stories});
    publish();
  }

  function onDelete({peerId, id}) {
    const peer = peers.get(peerId);
    if(!peer) return;
    const stories = peer.stories.filter(story => story.id !== id);
    if(stories.length)
      peers.set(peerId, {...peer, stories});
    else
      peers.delete(peerId);
    publish();
  }

  function onRead({peerId, maxReadId}) {
    const peer = peers.get(peerId);
    if(!peer) return;
    peers.set(peerId, {...peer, maxReadId});
    publish();
  }

  function replacePeer(peerId, result) {
    if(disposed || !!positions.get(peerId) !== hidden) return;
    if(result.stories.length) {
      addPeer({peerId, stories: result.stories, maxReadId: backend.model.story.maxReadId(result)});
    } else peers.delete(peerId);
    publish();
  }

  async function onPosition({peerId, position}) {
    const archived = position?.type === 'archive';
    positions.set(peerId, archived);
    if(!position || archived !== hidden) {
      if(peers.delete(peerId)) publish();
    } else if(state.ready && !peers.has(peerId)) {
      replacePeer(peerId, await backend.stories.getPeerStories(peerId));
    }
  }

  async function refresh() {
    if(document.hidden || !state.ready || !peers.size) return;
    if(!hidden) await backend.stories.refreshReadStories();
    const latest = await backend.stories.getLatest([...peers.keys()]);
    for(const {peerId, maxId} of latest) {
      const peer = peers.get(peerId);
      if(peer && peer.stories.at(-1).id !== maxId) {
        replacePeer(peerId, await backend.stories.getPeerStories(peerId, true));
      }
    }
  }

  const onFocus = () => refresh().catch(() => toastNew({langPackKey: 'Error.AnError'}));
  window.addEventListener('focus', onFocus);
  const cleanups = [
    () => window.removeEventListener('focus', onFocus),
    backend.events.on(BACKEND_EVENTS.STORIES_POSITION, onPosition),
    backend.events.on(BACKEND_EVENTS.STORY_NEW, onNew),
    backend.events.on(BACKEND_EVENTS.STORY_UPDATE, onUpdate),
    backend.events.on(BACKEND_EVENTS.STORY_DELETED, onDelete),
    backend.events.on(BACKEND_EVENTS.STORIES_READ, onRead)
  ];

  return {
    state,
    hidden,
    async load() {
      const page = await backend.stories.getAllStories({hidden});
      if(disposed) return;
      for(const peer of page.peers) {
        positions.set(peer.peerId, hidden);
        addPeer(peer);
      }
      state.ready = true;
      publish();
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    dispose() {
      disposed = true;
      cleanups.forEach(cleanup => cleanup());
      listeners.clear();
    }
  };
}
