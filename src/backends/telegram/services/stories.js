import {createManagerService} from '../transport';

export const storiesBindings = Object.freeze({
  activateStealthMode: ['appStoriesManager', 'activateStealthMode'],
  cantPinDeleteStories: ['appStoriesManager', 'cantPinDeleteStories'],
  deleteStories: ['appStoriesManager', 'deleteStories'],
  editStory: ['appStoriesManager', 'editStory'],
  getAlbumStories: ['appStoriesManager', 'getAlbumStories'],
  getAlbums: ['appStoriesManager', 'getAlbums'],
  getAllStories: ['appStoriesManager', 'getAllStories'],
  getChatsToSend: ['appStoriesManager', 'getChatsToSend'],
  getPeerStories: ['appStoriesManager', 'getPeerStories'],
  getPeerStoriesSegments: ['appStoriesManager', 'getPeerStoriesSegments'],
  getPeersStoriesSegments: ['appStoriesManager', 'getPeersStoriesSegments'],
  getPinnedStories: ['appStoriesManager', 'getPinnedStories'],
  getStealthMode: ['appStoriesManager', 'getStealthMode'],
  getStoriesArchive: ['appStoriesManager', 'getStoriesArchive'],
  getStoriesById: ['appStoriesManager', 'getStoriesById'],
  getStoryById: ['appStoriesManager', 'getStoryById'],
  getStoryReactionsList: ['appStoriesManager', 'getStoryReactionsList'],
  getStoryViewsList: ['appStoriesManager', 'getStoryViewsList'],
  getUnreadType: ['appStoriesManager', 'getUnreadType'],
  hasArchive: ['appStoriesManager', 'hasArchive'],
  hasRights: ['appStoriesManager', 'hasRights'],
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
