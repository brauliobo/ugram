/** Documented errors of the stories methods (core.telegram.org/method/stories.*). */
export const STORY_ERRORS = {
  'stats.getStoryStats': {STORY_ID_INVALID: 400, PEER_ID_INVALID: 400},
  'stories.exportStoryLink': {PEER_ID_INVALID: 400, STORY_ID_INVALID: 400},
  'stories.canSendStory': {
    CHANNEL_INVALID: 400,
    CHAT_ADMIN_REQUIRED: 400,
    PEER_ID_INVALID: 400
  },
  'stories.sendStory': {
    IMAGE_PROCESS_FAILED: 400,
    MEDIA_EMPTY: 400,
    PEER_ID_INVALID: 400,
    STORIES_TOO_MUCH: 400,
    STORY_PERIOD_INVALID: 400,
    VIDEO_FILE_INVALID: 400
  },
  'stories.editStory': {
    PEER_ID_INVALID: 400,
    STORY_ID_INVALID: 400,
    STORY_NOT_MODIFIED: 400
  },
  'stories.deleteStories': {
    PEER_ID_INVALID: 400,
    STORY_ID_INVALID: 400
  },
  'stories.togglePinned': {
    PEER_ID_INVALID: 400,
    STORY_ID_INVALID: 400
  },
  'stories.togglePinnedToTop': {
    PEER_ID_INVALID: 400,
    STORIES_TOO_MUCH: 400,
    STORY_ID_INVALID: 400
  },
  'stories.getStoriesByID': {
    CHANNEL_INVALID: 400,
    PEER_ID_INVALID: 400,
    STORY_ID_INVALID: 400
  },
  'stories.getPinnedStories': {
    CHANNEL_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'stories.getStoriesArchive': {
    CHANNEL_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'stories.getPeerStories': {
    CHANNEL_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'stories.getStoryViewsList': {
    PEER_ID_INVALID: 400,
    STORY_ID_INVALID: 400
  },
  'stories.getStoryReactionsList': {
    PEER_ID_INVALID: 400,
    STORY_ID_INVALID: 400
  },
  'stories.reorderAlbums': {
    PEER_ID_INVALID: 400
  },
  'stories.sendReaction': {
    PEER_ID_INVALID: 400,
    REACTION_INVALID: 400,
    STORY_ID_INVALID: 400
  }
};
