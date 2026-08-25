import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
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

export function getUserProfileDialogCapabilities({peerId, myId, user, fullUser, isContact}) {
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
  fullUser,
  isContact,
  mediaCount,
  muted,
  myId,
  name,
  peerId,
  phone,
  personalChannel,
  status,
  user,
  username
}) {
  const usernames = getPeerActiveUsernames(user || {});
  const stories = getProfileStoryItems(fullUser?.stories);
  const music = getProfileMusicDetails(fullUser?.saved_music);
  const link = usernames[0] ? `t.me/${usernames[0]}` : undefined;
  return {
    about: asProfileText(fullUser?.about),
    birthday: getProfileBirthdayDetails(fullUser?.birthday),
    capabilities: getUserProfileDialogCapabilities({
      peerId,
      myId,
      user,
      fullUser,
      isContact
    }),
    dataCenter: getUserProfileDataCenter(user, fullUser),
    entries: getUserProfileDialogEntries({fullUser, mediaCount}),
    location: fullUser?.business_location?.address || fullUser?.location?.address,
    muted,
    name,
    peerId,
    phone,
    contactNote: asProfileText(fullUser?.note),
    fullUser,
    hasSavedMusic: !!music,
    isMe: isProfileSelf(peerId, myId),
    link,
    music,
    personalChannel,
    pinnedGifts: getProfilePinnedGifts(fullUser?.pinned_gifts),
    postsCount: fullUser?.stories?.count || stories.length,
    status,
    stories,
    usernames,
    username: username || (usernames[0] ? `@${usernames[0]}` : ''),
    bot: !!user?.pFlags?.bot,
    botInfo: fullUser?.bot_info
  };
}
