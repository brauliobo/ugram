import {createManagerService} from '../transport';

export const storiesBindings = Object.freeze({
  activateStealthMode: ['appStoriesManager', 'activateStealthMode'],
  deleteStories: ['appStoriesManager', 'deleteStories'],
  editStory: ['appStoriesManager', 'editStory'],
  getAlbumStories: ['appStoriesManager', 'getAlbumStories'],
  getAlbums: ['appStoriesManager', 'getAlbums'],
  getAllStories: ['appStoriesManager', 'getAllStories', ({next, state, hidden}) => [next, state, hidden]],
  getByIds: ['appStoriesManager', 'getByIds'],
  getChatsToSend: ['appStoriesManager', 'getChatsToSend'],
  getPeerStories: ['appStoriesManager', 'getPeerStories'],
  getPeerStoriesSegments: ['appStoriesManager', 'getPeerStoriesSegments'],
  getPeersStoriesSegments: ['appStoriesManager', 'getPeersStoriesSegments'],
  getPinnedStories: ['appStoriesManager', 'getPinnedStories', ({peerId, limit, offsetId}) => [peerId, limit, offsetId]],
  getStealthMode: ['appStoriesManager', 'getStealthMode'],
  getStoriesArchive: ['appStoriesManager', 'getStoriesArchive', ({peerId, limit, offsetId}) => [peerId, limit, offsetId]],
  getStoryReactionsList: ['appStoriesManager', 'getStoryReactionsList'],
  getStoryViewsList: ['appStoriesManager', 'getStoryViewsList'],
  getUnreadType: ['appStoriesManager', 'getUnreadType', ({peerId, storyId, cache}) => [peerId, storyId, cache]],
  hasArchive: ['appStoriesManager', 'hasArchive'],
  readStories: ['appStoriesManager', 'readStories'],
  reorderAlbums: ['appStoriesManager', 'reorderAlbums'],
  reportStory: ['appStoriesManager', 'report'],
  sendStory: ['appStoriesManager', 'sendStory'],
  togglePinnedStory: ['appStoriesManager', 'togglePinned'],
  toggleStoryPinnedToTop: ['appStoriesManager', 'togglePinnedToTop']
});

export function createStoriesService(context) {
  return createManagerService(storiesBindings, context);
}
