import {createManagerService, requireTelegramProxy} from '../transport';

export const profileBindings = Object.freeze({
  canGiftPremium: ['appProfileManager', 'canGiftPremium'],
  canViewStatistics: ['appProfileManager', 'canViewStatistics'],
  clearFallbackProfilePhoto: ['appProfileManager', 'clearFallbackProfilePhoto'],
  deletePhotos: ['appProfileManager', 'deletePhotos'],
  downloadAvatar: ['appAvatarsManager', 'downloadAvatar'],
  getAdminedPersonalChannels: ['appProfileManager', 'getAdminedPersonalChannels'],
  getAvatarVideoStartTs: ['appAvatarsManager', 'getAvatarVideoStartTs'],
  getBotInfo: ['appProfileManager', 'getBotInfo'],
  getCachedFullChat: ['appProfileManager', 'getCachedFullChat'],
  getCachedFullUser: ['appProfileManager', 'getCachedFullUser'],
  getCachedProfileByPeerId: ['appProfileManager', 'getCachedProfileByPeerId'],
  getChannelFull: ['appProfileManager', 'getChannelFull'],
  getChannelParticipant: ['appProfileManager', 'getChannelParticipant'],
  getChannelParticipants: ['appProfileManager', 'getChannelParticipants'],
  getChatFull: ['appProfileManager', 'getChatFull'],
  getChatInviteLink: ['appProfileManager', 'getChatInviteLink'],
  getFullPhoto: ['appProfileManager', 'getFullPhoto'],
  getMentions: ['appProfileManager', 'getMentions'],
  getParticipant: ['appProfileManager', 'getParticipant'],
  getParticipants: ['appProfileManager', 'getParticipants'],
  getPeerSettings: ['appProfileManager', 'getPeerSettings'],
  getPeerTypings: ['appProfileManager', 'getPeerTypings'],
  getProfile: ['appProfileManager', 'getProfile'],
  getProfileByPeerId: ['appProfileManager', 'getProfileByPeerId'],
  getSavedMusic: ['appProfileManager', 'getSavedMusic'],
  hasBussinesIntro: ['appProfileManager', 'hasBussinesIntro'],
  hidePeerSettingsBar: ['appProfileManager', 'hidePeerSettingsBar'],
  invalidateAvatar: ['appAvatarsManager', 'invalidateAvatar'],
  isCachedUserBlocked: ['appProfileManager', 'isCachedUserBlocked'],
  loadAvatar: ['appAvatarsManager', 'loadAvatar'],
  refreshFullPeer: ['appProfileManager', 'refreshFullPeer'],
  refreshPeerSettings: ['appProfileManager', 'refreshPeerSettings'],
  refreshPeerSettingsIfNeeded: ['appProfileManager', 'refreshPeerSettingsIfNeeded'],
  setBotInfo: ['appProfileManager', 'setBotInfo'],
  setMainProfileTab: ['appProfileManager', 'setMainProfileTab'],
  setMyBirthday: ['appProfileManager', 'setMyBirthday'],
  suggestUserBirthday: ['appProfileManager', 'suggestUserBirthday'],
  toggleNoForwards: ['appProfileManager', 'toggleNoForwards'],
  updatePersonalChannel: ['appProfileManager', 'updatePersonalChannel'],
  updateProfile: ['appProfileManager', 'updateProfile'],
  updateProfilePhoto: ['appProfileManager', 'updateProfilePhoto'],
  updateUserNote: ['appProfileManager', 'updateUserNote'],
  uploadContactProfilePhoto: ['appProfileManager', 'uploadContactProfilePhoto'],
  uploadProfilePhoto: ['appProfileManager', 'uploadProfilePhoto']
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
    peekFullPeer: (peerId) => requireTelegramProxy('profile.peekFullPeer').getCachedFullPeer(peerId),
    peekIsAvatarCached: (peerId, size) => requireTelegramProxy('profile.peekIsAvatarCached').isAvatarCached(peerId, size)
  });
}
