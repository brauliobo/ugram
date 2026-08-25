import rootScope from '@lib/rootScope';
import {openStoriesViewer} from '@components/stories/storyViewerMount';
import {toastNew} from '@components/toast';

export const STORY_DURATION = 5000;

export const createStoriesViewer = props => {
  const peer = props.peers?.[props.index || 0] || props.peers?.[0];
  const stories = props.stories || peer?.stories || [];
  return openStoriesViewer({...props, peerId: props.peerId || peer?.peerId, stories, index: props.index ?? peer?.index ?? 0});
};

export const createStoriesViewerWithProvider = (viewerProps, providerProps = {}) => {
  return createStoriesViewer({
    ...viewerProps,
    peers: providerProps.peers || viewerProps.peers,
    index: providerProps.index ?? viewerProps.index
  });
};

export const createStoriesViewerWithStory = props => createStoriesViewer({
  ...props,
  peers: [{
    peerId: props.peerId,
    stories: [props.storyItem],
    index: 0,
    count: 1
  }],
  index: 0
});

export async function createStoriesViewerWithPeer(props) {
  const peerStories = await rootScope.managers.appStoriesManager.getPeerStories(props.peerId);
  if(props.id) {
    const storyItem = await rootScope.managers.appStoriesManager.getStoryById(props.peerId, props.id);
    if(!storyItem) {
      toastNew({langPackKey: 'Story.ExpiredToast'});
      return;
    }
    return createStoriesViewerWithStory({...props, storyItem, singleStory: true});
  }
  return createStoriesViewer({
    ...props,
    peers: [{
      peerId: props.peerId,
      stories: peerStories.stories || [],
      maxReadId: peerStories.max_read_id,
      index: props.index,
      count: peerStories.stories?.length || 0
    }],
    index: 0
  });
}
