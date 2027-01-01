import backend from '@backend';
import {isDeletedOrEmptyPeer} from '@helpers/isDeletedOrUnavailableError';
import {appSettings as defaultAppSettings} from '@stores/appSettings';
import {
  asProfileText,
  getProfileBirthdayDetails,
  getProfileBusinessWorkHours,
  getProfileHeaderStyle,
  getProfileMusicDetails,
  getProfilePeerIdDetails,
  getProfilePinnedGifts,
  getProfileStoryItems,
  isProfileSelf
} from './profilePresentation';

export const ProfileDialogSection = Object.freeze({
  posts: 'stories',
  sharedMedia: 'media',
  commonGroups: 'groups'
});

export function formatProfileBusinessWorkHours(workHours, now = new Date()) {
  return getProfileBusinessWorkHours(workHours, now);
}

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
  const isBot = backend.model.peer.isBot(user);
  const isSupport = backend.model.peer.isSupport(user);
  const blocked = backend.model.peer.isBlocked(fullUser);

  return {
    addContact: !isSelf && !isBot && !isContact,
    block: !isSelf && !isSupport && !blocked,
    call: !isSelf && !isBot && backend.model.peer.hasPhoneCallsAvailable(fullUser) && !backend.model.peer.hasPhoneCallsPrivate(fullUser),
    editContact: !isSelf && !!isContact,
    message: !isSelf,
    report: !isSelf && !isSupport,
    shareContact: !isSelf && !!isContact && !!user?.phone,
    unblock: !isSelf && !isSupport && blocked
  };
}

export function getUserProfileDialogEntries({fullUser, mediaCount}) {
  const storiesCount = fullUser?.stories?.stories?.length || 0;
  const hasPosts = storiesCount > 0 || backend.model.peer.hasStoriesPinnedAvailable(fullUser);
  const commonGroupsCount = backend.model.peer.commonChatsCount(fullUser) || 0;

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
  return backend.model.peer.dataCenterId(backend.model.peer.profilePhotos(fullUser)?.main) ||
    backend.model.peer.dataCenterId(backend.model.peer.photo(user));
}

export function getUserProfileDialogSnapshot({
  appSettings = defaultAppSettings,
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
  pinnedGifts,
  status,
  unavailable,
  user,
  username
}) {
  const deleted = !!(isDeleted || isDeletedOrEmptyPeer(user));
  const isUnavailable = !!(unavailable || deleted);
  const usernames = backend.model.peer.activeUsernames(user);
  const stories = getProfileStoryItems(fullUser?.stories);
  const businessProfile = !isUnavailable ? backend.model.peer.businessProfile(fullUser) : undefined;
  const music = getProfileMusicDetails(!isUnavailable ? backend.model.peer.savedMusic(fullUser) : undefined);
  const link = !isUnavailable && usernames[0] ? `t.me/${usernames[0]}` : undefined;
  return {
    about: isUnavailable ? '' : asProfileText(fullUser?.about),
    birthday: isUnavailable ? undefined : getProfileBirthdayDetails(fullUser?.birthday),
    bot: !isUnavailable && backend.model.peer.isBot(user),
    botInfo: isUnavailable ? undefined : backend.model.peer.botInfos(fullUser)[0],
    businessWorkHours: isUnavailable ? undefined : formatProfileBusinessWorkHours(businessProfile?.workHours),
    capabilities: getUserProfileDialogCapabilities({
      peerId,
      myId,
      user,
      fullUser,
      isContact,
      isDeleted: deleted,
      unavailable: isUnavailable
    }),
    contactNote: isUnavailable ? '' : asProfileText(fullUser?.note),
    dataCenter: isUnavailable ? undefined : getUserProfileDataCenter(user, fullUser),
    entries: isUnavailable ? [] : getUserProfileDialogEntries({fullUser, mediaCount}),
    error: isUnavailable ? undefined : error,
    fullUser,
    hasSavedMusic: !isUnavailable && !!music,
    headerStyle: isUnavailable ? undefined : getProfileHeaderStyle(user),
    isDeleted: deleted,
    isMe: isProfileSelf(peerId, myId),
    link,
    location: isUnavailable ? undefined : (businessProfile?.location?.address || fullUser?.location?.address),
    music: isUnavailable ? undefined : music,
    muted: !!muted,
    name,
    peerId,
    peerIdDisplay: isUnavailable ? undefined : getProfilePeerIdDetails(peerId, user, fullUser, {
      showPeerIds: !!appSettings?.showPeerIds
    }),
    personalChannel: isUnavailable ? undefined : personalChannel,
    phone: isUnavailable ? undefined : phone,
    pinnedGifts: isUnavailable ? [] : getProfilePinnedGifts(pinnedGifts ?? fullUser?.pinned_gifts),
    postsCount: isUnavailable ? 0 : (fullUser?.stories?.count || stories.length),
    starsRating: isUnavailable ? undefined : backend.model.peer.starsRating(fullUser),
    status,
    stories: isUnavailable ? [] : stories,
    unavailable: isUnavailable,
    user: isUnavailable ? undefined : user,
    usernames: isUnavailable ? [] : usernames,
    username: isUnavailable ? '' : (username || (usernames[0] ? `@${usernames[0]}` : ''))
  };
}
