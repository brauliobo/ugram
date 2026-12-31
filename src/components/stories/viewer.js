import rootScope from '@lib/rootScope';
import {openStoriesViewer} from '@components/stories/storyViewerMount';
import {toastNew} from '@components/toast';

export const STORY_DURATION = 5000;

function isUsableStoryEntry(item) {
  if(typeof item === 'number') {
    return Number.isFinite(item) && item > 0;
  }
  return Boolean(item && item._ !== 'storyItemDeleted' && item.id !== undefined);
}

function getStoryEntryId(item) {
  return typeof item === 'number' ? item : item?.id;
}

function resolveInitialStoryIndex(stories, maxReadId = 0) {
  if(!Array.isArray(stories) || !stories.length) {
    return 0;
  }
  if(maxReadId > 0) {
    const unreadIdx = stories.findIndex((item) => getStoryEntryId(item) > maxReadId);
    if(unreadIdx !== -1) {
      return unreadIdx;
    }
  }
  return 0;
}

export const createStoriesViewer = (props) => {
  const hasPeers = Array.isArray(props.peers) && props.peers.length > 0;
  const peerIndex = props.peerIndex ?? (hasPeers ? (props.index || 0) : 0);
  const peer = hasPeers ? (props.peers[peerIndex] || props.peers[0]) : undefined;
  const rawStories = props.stories || peer?.stories || [];
  const stories = rawStories.filter(isUsableStoryEntry);
  const storyIndex = props.storyIndex ??
    (hasPeers ? (peer?.index ?? resolveInitialStoryIndex(stories, peer?.maxReadId)) : (props.index ?? 0));
  return openStoriesViewer({
    ...props,
    peerId: props.peerId || peer?.peerId,
    stories,
    index: storyIndex
  });
};

export const createStoriesViewerWithProvider = (viewerProps, providerProps = {}) => {
  return createStoriesViewer({
    ...viewerProps,
    peers: providerProps.peers || viewerProps.peers,
    index: viewerProps.index ?? providerProps.index
  });
};

export const createStoriesViewerWithStory = (props) => createStoriesViewer({
  ...props,
  peers: [{
    peerId: props.peerId,
    stories: [props.storyItem],
    index: 0,
    count: 1
  }],
  peerIndex: 0,
  storyIndex: 0,
  index: 0
});

export async function createStoriesViewerWithPeer(props) {
  const managers = props.managers || rootScope.managers;
  const appStoriesManager = managers.appStoriesManager;
  const peerStories = await Promise.resolve(appStoriesManager.getPeerStories(props.peerId)).catch(() => undefined);
  const ringStories = (peerStories?.stories || []).filter(isUsableStoryEntry);

  if(props.id) {
    const storyItem = await Promise.resolve(appStoriesManager.getStoryById(props.peerId, props.id)).catch(() => undefined);
    if(!storyItem || storyItem._ === 'storyItemDeleted') {
      toastNew({langPackKey: 'Story.ExpiredToast'});
      return;
    }
    const existingIdx = ringStories.findIndex((item) => getStoryEntryId(item) === storyItem.id);
    if(existingIdx !== -1 && !props.singleStory) {
      const hydratedRing = ringStories.slice();
      hydratedRing[existingIdx] = storyItem;
      return createStoriesViewer({
        ...props,
        managers,
        peers: [{
          peerId: props.peerId,
          stories: hydratedRing,
          maxReadId: peerStories?.max_read_id,
          index: existingIdx,
          count: hydratedRing.length
        }],
        peerIndex: 0,
        storyIndex: existingIdx
      });
    }
    return createStoriesViewerWithStory({...props, managers, storyItem, singleStory: true});
  }

  if(!ringStories.length) {
    toastNew({langPackKey: 'Story.ExpiredToast'});
    return;
  }

  const initialIndex = props.index !== undefined
    ? props.index
    : resolveInitialStoryIndex(ringStories, peerStories?.max_read_id);

  return createStoriesViewer({
    ...props,
    managers,
    peers: [{
      peerId: props.peerId,
      stories: ringStories,
      maxReadId: peerStories?.max_read_id,
      index: initialIndex,
      count: ringStories.length
    }],
    peerIndex: 0,
    storyIndex: initialIndex
  });
}
