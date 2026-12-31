import {StoryKind} from '@backend/model/kinds.js';

const STORY_KIND_MAP = Object.freeze({
  storyItem: StoryKind.ITEM,
  storyItemDeleted: StoryKind.DELETED,
  storyItemSkipped: StoryKind.SKIPPED
});

export default Object.freeze({
  kind: (story) => (story && STORY_KIND_MAP[story._]) || StoryKind.EMPTY,
  isItem: (story) => story?._ === 'storyItem',
  isDeleted: (story) => story?._ === 'storyItemDeleted',
  isSkipped: (story) => story?._ === 'storyItemSkipped',
  isEmpty: (story) => !story || !STORY_KIND_MAP[story._],
  isPinned: (story) => !!story?.pFlags?.pinned,
  isNoForwards: (story) => !!story?.pFlags?.noforwards,
  isOut: (story) => !!story?.pFlags?.out,
  isPublic: (story) => !!story?.pFlags?.public,
  isCloseFriends: (story) => !!story?.pFlags?.close_friends,
  isContacts: (story) => !!story?.pFlags?.contacts,
  isSelectedContacts: (story) => !!story?.pFlags?.selected_contacts,
  isEdited: (story) => !!story?.pFlags?.edited,
  hasMore: (result) => !!result?.pFlags?.has_more
});
