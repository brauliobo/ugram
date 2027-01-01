import {createManagerService, requireTelegramProxy} from '../transport';

export const profileBindings = Object.freeze({
  clearFallbackPhoto: ['appProfileManager', 'clearFallbackProfilePhoto'],
  deletePhotos: ['appProfileManager', 'deletePhotos'],
  downloadAvatar: ['appAvatarsManager', 'downloadAvatar', ({peerId, photo, size}) => [peerId, photo, size]],
  getFull: ['appProfileManager', 'getFullPeer'],
  getPersonalChannelCandidates: ['appProfileManager', 'getAdminedPersonalChannels'],
  getAvatarVideoStartTs: ['appAvatarsManager', 'getAvatarVideoStartTs', ({peerId, photo, full}) => [peerId, photo, full]],
  getChannelParticipant: ['appProfileManager', 'getChannelParticipant'],
  getChannelParticipants: ['appProfileManager', 'getChannelParticipants'],
  getFullPhoto: ['appProfileManager', 'getFullPhoto'],
  getParticipant: ['appProfileManager', 'getParticipant'],
  getParticipants: ['appProfileManager', 'getParticipants'],
  getPeerSettings: ['appProfileManager', 'getPeerSettings'],
  getSavedMusic: ['appProfileManager', 'getSavedMusic', ({peerId, offset, limit}) => [peerId, offset, limit]],
  dismissPeerSettingsBar: ['appProfileManager', 'hidePeerSettingsBar'],
  invalidateAvatar: ['appAvatarsManager', 'invalidateAvatar'],
  loadAvatar: ['appAvatarsManager', 'loadAvatar'],
  refreshPeerSettings: ['appProfileManager', 'refreshPeerSettings'],
  refreshPeerSettingsIfNeeded: ['appProfileManager', 'refreshPeerSettingsIfNeeded'],
  setMainTab: ['appProfileManager', 'setMainProfileTab'],
  setBirthday: ['appProfileManager', 'setMyBirthday'],
  suggestBirthday: ['appProfileManager', 'suggestUserBirthday'],
  setNoForwards: ['appProfileManager', 'toggleNoForwards', ({peerId, enabled, requestMessageId}) => [peerId, enabled, requestMessageId]],
  setPersonalChannel: ['appProfileManager', 'updatePersonalChannel', (channelPeerId) => [channelPeerId?.toChatId()]],
  updateOwn: ['appProfileManager', 'updateProfile', ({firstName, lastName, bio}) => [firstName, lastName, bio]],
  setMainPhoto: ['appProfileManager', 'updateProfilePhoto'],
  setUserNote: ['appProfileManager', 'updateUserNote'],
  uploadContactPhoto: ['appProfileManager', 'uploadContactProfilePhoto'],
  uploadPhoto: ['appProfileManager', 'uploadProfilePhoto'],
  getDefaultEmojiStatuses: ['appUsersManager', 'getDefaultEmojiStatuses'],
  getRecentEmojiStatuses: ['appUsersManager', 'getRecentEmojiStatuses']
});

export function createProfileService(context) {
  const service = createManagerService(profileBindings, context);
  return Object.assign(service, {
    invalidateAvatarCached: (peerId, size, failedUrl, options) =>
      requireTelegramProxy('profile.invalidateAvatarCached').invalidateAvatar(peerId, size, failedUrl, options),
    loadAvatarCached: (peerId, photo, size, accountNumber) =>
      requireTelegramProxy('profile.loadAvatarCached').loadAvatar(peerId, photo, size, accountNumber),
    peekAvatarURL: (peerId, photo, size) =>
      requireTelegramProxy('profile.peekAvatarURL').getCachedAvatarURL(peerId, photo, size),
    peekFull: (peerId) => requireTelegramProxy('profile.peekFull').getCachedFullPeer(peerId),
    peekIsAvatarCached: (peerId, size) => requireTelegramProxy('profile.peekIsAvatarCached').isAvatarCached(peerId, size)
  });
}
