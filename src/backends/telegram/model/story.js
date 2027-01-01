import {StoryKind, StoryRight} from '@backend/model/kinds.js';
import hasChatRights from '@appManagers/utils/chats/hasRights';

const STORY_KIND_MAP = Object.freeze({
  storyItem: StoryKind.ITEM,
  storyItemDeleted: StoryKind.DELETED,
  storyItemSkipped: StoryKind.SKIPPED
});

function hasStoryRights(peer, story, right, myId) {
  if(!peer) return false;
  if(peer._ === 'user') {
    return myId !== undefined ? Number(peer.id) === Number(myId) : !!peer.pFlags?.self;
  }
  const canEdit = hasChatRights(peer, 'edit_stories');
  const canPost = hasChatRights(peer, 'post_stories');
  const canDelete = hasChatRights(peer, 'delete_stories');
  const isMyStory = !!story?.pFlags?.out;
  switch(right) {
    case StoryRight.SEND:
      return canPost;
    case StoryRight.EDIT:
      return !isMyStory ? canEdit : canPost;
    case StoryRight.DELETE:
      return !isMyStory ? canDelete : canPost;
    case StoryRight.ARCHIVE:
    case StoryRight.PIN:
      return canEdit;
    default:
      return false;
  }
}

export default Object.freeze({
  linkTarget: ({story, story_id}) => story === undefined ? undefined : {
    storyId: story_id === undefined ? undefined : +story_id
  },
  linkParams: ({peerId, storyId}) => ({
    p: String(peerId),
    story: '1',
    ...(storyId === undefined ? {} : {story_id: String(storyId)})
  }),
  kind: (story) => (story && STORY_KIND_MAP[story._]) || StoryKind.EMPTY,
  liveStream: story => story?.media?._ === 'messageMediaVideoStream' ? story.media.call : undefined,
  place(story) {
    const area = story?.media_areas?.find(item => item._ === 'mediaAreaVenue' || item._ === 'mediaAreaGeoPoint');
    if(!area) return;
    return {title: area.title || area.address?.city || area.address?.street, reference: area};
  },
  hasReaction: story => !!story?.sent_reaction,
  isItem: (story) => story?._ === 'storyItem',
  isDeleted: (story) => story?._ === 'storyItemDeleted',
  isSkipped: (story) => story?._ === 'storyItemSkipped',
  isPinned: (story) => !!story?.pFlags?.pinned,
  isNoForwards: (story) => !!story?.pFlags?.noforwards,
  isOut: (story) => !!story?.pFlags?.out,
  isPublic: (story) => !!story?.pFlags?.public,
  isCloseFriends: (story) => !!story?.pFlags?.close_friends,
  isContacts: (story) => !!story?.pFlags?.contacts,
  isSelectedContacts: (story) => !!story?.pFlags?.selected_contacts,
  isEdited: (story) => !!story?.pFlags?.edited,
  hasMore: (result) => !!result?.pFlags?.has_more,
  stealthMode: (mode) => mode && {activeUntil: mode.active_until_date, cooldownUntil: mode.cooldown_until_date},
  albumId: (album) => album?.album_id,
  maxReadId: (peerStories) => peerStories?.max_read_id,
  hasRights: hasStoryRights,
  canModify: (stories, peer, myId) => {
    let cantPin = !stories.length;
    let cantDelete = !stories.length;
    for(const story of stories) {
      if(!cantPin) cantPin = !hasStoryRights(peer, story, StoryRight.PIN, myId);
      if(!cantDelete) cantDelete = !hasStoryRights(peer, story, StoryRight.DELETE, myId);
      if(cantPin && cantDelete) break;
    }
    return {cantPin, cantDelete};
  }
});
