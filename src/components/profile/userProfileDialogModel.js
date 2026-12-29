import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import {isDeletedOrEmptyPeer} from '@helpers/isDeletedOrUnavailableError';
import {
  asProfileText,
  getProfileBirthdayDetails,
  getProfileMusicDetails,
  getProfilePinnedGifts,
  getProfileStoryItems,
  isProfileSelf
} from './profilePresentation';

export const ProfileDialogSection = Object.freeze({
  posts: 'stories',
  sharedMedia: 'media',
  commonGroups: 'groups'
});

export function getUserProfileDialogCapabilities({
  peerId,
  myId,
  user,
  fullUser,
  isContact,
  isDeleted,
  unavailable
}) {
  if(isDeleted || unavailable || isDeletedOrEmptyPeer(user)) {
    return {
      addContact: false,
      block: false,
      call: false,
      editContact: false,
      message: false,
      report: false,
      shareContact: false,
      unblock: false
    };
  }
  const isSelf = isProfileSelf(peerId, myId);
  const isBot = !!user?.pFlags?.bot;
  const isSupport = !!user?.pFlags?.support;
  const blocked = !!fullUser?.pFlags?.blocked;

  return {
    addContact: !isSelf && !isBot && !isContact,
    block: !isSelf && !isSupport && !blocked,
    call: !isSelf && !isBot && !!fullUser?.pFlags?.phone_calls_available && !fullUser?.pFlags?.phone_calls_private,
    editContact: !isSelf && !!isContact,
    message: !isSelf,
    report: !isSelf && !isSupport,
    shareContact: !isSelf && !!isContact && !!user?.phone,
    unblock: !isSelf && !isSupport && blocked
  };
}

export function getUserProfileDialogEntries({fullUser, mediaCount}) {
  const storiesCount = fullUser?.stories?.stories?.length || 0;
  const hasPosts = storiesCount > 0 || !!fullUser?.pFlags?.stories_pinned_available;
  const commonGroupsCount = fullUser?.common_chats_count || 0;

  return [{
    count: storiesCount,
    section: ProfileDialogSection.posts,
    visible: hasPosts
  }, {
    count: mediaCount,
    section: ProfileDialogSection.sharedMedia,
    visible: mediaCount !== undefined
  }, {
    count: commonGroupsCount,
    section: ProfileDialogSection.commonGroups,
    visible: commonGroupsCount > 0
  }];
}

export function getUserProfileDataCenter(user, fullUser) {
  return fullUser?.profile_photo?.dc_id || user?.photo?.dc_id;
}

export function getUserProfileDialogSnapshot({
  error,
  fullUser,
  isContact,
  isDeleted,
  mediaCount,
  muted,
  myId,
  name,
  peerId,
  phone,
  personalChannel,
  status,
  unavailable,
  user,
  username
}) {
  const deleted = !!(isDeleted || isDeletedOrEmptyPeer(user));
  const isUnavailable = !!(unavailable || deleted);
  const usernames = getPeerActiveUsernames(user || {});
  const stories = getProfileStoryItems(fullUser?.stories);
  const music = getProfileMusicDetails(fullUser?.saved_music);
  const link = !isUnavailable && usernames[0] ? `t.me/${usernames[0]}` : undefined;
  return {
    about: isUnavailable ? '' : asProfileText(fullUser?.about),
    birthday: isUnavailable ? undefined : getProfileBirthdayDetails(fullUser?.birthday),
    capabilities: getUserProfileDialogCapabilities({
      peerId,
      myId,
      user,
      fullUser,
      isContact,
      isDeleted: deleted,
      unavailable: isUnavailable
    }),
    dataCenter: isUnavailable ? undefined : getUserProfileDataCenter(user, fullUser),
    entries: isUnavailable ? [] : getUserProfileDialogEntries({fullUser, mediaCount}),
    error: isUnavailable ? undefined : error,
    isDeleted: deleted,
    location: isUnavailable ? undefined : (fullUser?.business_location?.address || fullUser?.location?.address),
    muted: !!muted,
    name,
    peerId,
    phone: isUnavailable ? undefined : phone,
    contactNote: isUnavailable ? '' : asProfileText(fullUser?.note),
    fullUser,
    hasSavedMusic: !isUnavailable && !!music,
    isMe: isProfileSelf(peerId, myId),
    link,
    music: isUnavailable ? undefined : music,
    personalChannel: isUnavailable ? undefined : personalChannel,
    pinnedGifts: isUnavailable ? [] : getProfilePinnedGifts(fullUser?.pinned_gifts),
    postsCount: isUnavailable ? 0 : (fullUser?.stories?.count || stories.length),
    status,
    stories: isUnavailable ? [] : stories,
    unavailable: isUnavailable,
    usernames: isUnavailable ? [] : usernames,
    username: isUnavailable ? '' : (username || (usernames[0] ? `@${usernames[0]}` : '')),
    bot: !isUnavailable && !!user?.pFlags?.bot,
    botInfo: isUnavailable ? undefined : fullUser?.bot_info
  };
}
