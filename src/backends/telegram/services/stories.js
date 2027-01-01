import {createManagerService} from '../transport';
import {refPeerId} from '../model/values';

function storyPage(result) {
  return {
    state: result.state,
    hasMore: !!result.pFlags.has_more,
    peers: result.peer_stories.map(({peer, stories, max_read_id = 0}) => ({
      peerId: refPeerId(peer),
      maxReadId: max_read_id,
      stories
    }))
  };
}

function viewerPage({views, count, nextOffset}) {
  return {count, nextOffset, views: views.map(({user_id, date, reaction}) => ({
    peerId: user_id.toPeerId(false), date, reaction
  }))};
}

function reactionPage({reactions, count, nextOffset}) {
  const entries = reactions.filter(item => item._ === 'storyReaction');
  return {count, nextOffset, reactions: entries.map(({peer_id, date, reaction}) => ({
    peerId: refPeerId(peer_id), date, reaction
  }))};
}

export const storiesBindings = Object.freeze({
  startLive: ['appStoriesManager', 'startLive', ({peerId, privacyRules}) => [{
    peerId, privacyRules, rtmpStream: true, messagesEnabled: false
  }], updates => updates.updates.find(update => update._ === 'updateStory' &&
    update.story.media?._ === 'messageMediaVideoStream').story],
  searchPublic: ['appStoriesManager', 'searchPosts', ({hashtag, place, offset}) => [{
    hashtag, area: place, offset
  }]],
  deleteAlbum: ['appStoriesManager', 'deleteAlbum'],
  updateAlbum: ['appStoriesManager', 'updateAlbum', ({peerId, albumId, ...changes}) => [peerId, albumId, changes]],
  createAlbum: ['appStoriesManager', 'createAlbum', ({peerId, title, storyIds}) => [peerId, title, storyIds]],
  getLatest: ['appStoriesManager', 'getPeerMaxStoryIds'],
  refreshReadStories: ['appStoriesManager', 'refreshReadStories'],
  setAllArchived: ['appStoriesManager', 'toggleAllStoriesHidden'],
  setArchived: ['appStoriesManager', 'toggleStoriesHidden'],
  setLiked: ['appStoriesManager', 'sendReaction', ({peerId, storyId, liked}) => [
    peerId, storyId, liked ? {_: 'reactionEmoji', emoticon: '❤'} : undefined
  ]],
  getViewCounts: ['appStoriesManager', 'getStoriesViews', undefined, views => views.map(view => view.views_count)],
  incrementStoryViews: ['appStoriesManager', 'incrementStoryViews'],
  exportStoryLink: ['appStoriesManager', 'exportStoryLink'],
  activateStealthMode: ['appStoriesManager', 'activateStealthMode'],
  deleteStories: ['appStoriesManager', 'deleteStories'],
  editStory: ['appStoriesManager', 'editStory'],
  getAlbumStories: ['appStoriesManager', 'getAlbumStories'],
  getAlbums: ['appStoriesManager', 'getAlbums'],
  getAllStories: ['appStoriesManager', 'getAllStories', ({next, state, hidden}) => [next, state, hidden], storyPage],
  getByIds: ['appStoriesManager', 'getByIds'],
  getChatsToSend: ['appStoriesManager', 'getChatsToSend'],
  getPeerStories: ['appStoriesManager', 'getPeerStories'],
  getPeerStoriesSegments: ['appStoriesManager', 'getPeerStoriesSegments'],
  getPeersStoriesSegments: ['appStoriesManager', 'getPeersStoriesSegments'],
  getPinnedStories: ['appStoriesManager', 'getPinnedStories', ({peerId, limit, offsetId}) => [peerId, limit, offsetId]],
  getStealthMode: ['appStoriesManager', 'getStealthMode'],
  getStoriesArchive: ['appStoriesManager', 'getStoriesArchive', ({peerId, limit, offsetId}) => [peerId, limit, offsetId]],
  getStoryReactionsList: ['appStoriesManager', 'getStoryReactionsList', undefined, reactionPage],
  getStoryViewsList: ['appStoriesManager', 'getStoryViewsList', undefined, viewerPage],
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
