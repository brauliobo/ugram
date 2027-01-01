import {getPeerDisplayName} from '@helpers/peerDisplayName';
import backend, {BACKEND_EVENTS} from '@backend';

export function createStoriesStore() {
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
    const peer = peers.get(peerId);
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

  const cleanups = [
    backend.events.on(BACKEND_EVENTS.STORY_NEW, onNew),
    backend.events.on(BACKEND_EVENTS.STORY_UPDATE, onUpdate),
    backend.events.on(BACKEND_EVENTS.STORY_DELETED, onDelete),
    backend.events.on(BACKEND_EVENTS.STORIES_READ, onRead)
  ];

  return {
    state,
    async load() {
      const page = await backend.stories.getAllStories({});
      if(disposed) return;
      page.peers.forEach(addPeer);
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
