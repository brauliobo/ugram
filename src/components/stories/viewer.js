import {openStoriesViewer} from '@components/stories/storyViewerMount';
import {toastNew} from '@components/toast';
import backend from '@backend';

function isUsableStoryEntry(item) {
  if(typeof item === 'number') {
    return Number.isFinite(item) && item > 0;
  }
  return Boolean(item && !backend.model.story.isDeleted(item) && item.id !== undefined);
}

function getStoryEntryId(item) {
  return typeof item === 'number' ? item : item?.id;
}

export function createStoriesViewer({stories, maxReadId = 0, index, ...options}) {
  const firstUnread = stories.findIndex(item => getStoryEntryId(item) > maxReadId);
  return openStoriesViewer({...options, stories, index: index ?? Math.max(0, firstUnread)});
}

export async function createStoriesViewerWithPeer(props) {
  const peerStories = await backend.stories.getPeerStories(props.peerId);
  const stories = peerStories.stories.filter(isUsableStoryEntry);

  if(props.id) {
    const [story] = await backend.stories.getByIds({peerId: props.peerId, storyIds: [props.id]});
    if(!story || backend.model.story.isDeleted(story)) {
      toastNew({langPackKey: 'Story.ExpiredToast'});
      return;
    }
    const index = stories.findIndex(item => getStoryEntryId(item) === story.id);
    if(index === -1 || props.singleStory)
      return openStoriesViewer({...props, stories: [story], index: 0});
    stories[index] = story;
    return openStoriesViewer({...props, stories, index});
  }

  if(!stories.length) {
    toastNew({langPackKey: 'Story.ExpiredToast'});
    return;
  }
  return createStoriesViewer({...props, stories, maxReadId: backend.model.story.maxReadId(peerStories)});
}
