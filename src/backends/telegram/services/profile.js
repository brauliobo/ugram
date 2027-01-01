import {fromParticipant} from '../participants';
import {createManagerService, requireTelegramProxy} from '../transport';

const fullGroups = new WeakMap();

function fullPeer(full) {
  if(full?._ !== 'chatFull') return full;
  if(!fullGroups.has(full)) {
    const list = full.participants;
    const forbidden = list._ === 'chatParticipantsForbidden';
    const participants = forbidden ? [] : list.participants.map(fromParticipant);
    fullGroups.set(full, {...full, participants: {forbidden, participants}});
  }
  return fullGroups.get(full);
}

export const profileBindings = Object.freeze({
  clearFallbackPhoto: ['appProfileManager', 'clearFallbackProfilePhoto'],
  deletePhotos: ['appProfileManager', 'deletePhotos'],
  downloadAvatar: ['appAvatarsManager', 'downloadAvatar', ({peerId, photo, size}) => [peerId, photo, size]],
  getFull: ['appProfileManager', 'getFullPeer', undefined, fullPeer],
  getPersonalChannelCandidates: ['appProfileManager', 'getAdminedPersonalChannels'],
  getAvatarVideoStartTs: ['appAvatarsManager', 'getAvatarVideoStartTs', ({peerId, photo, full}) => [peerId, photo, full]],
  getFullPhoto: ['appProfileManager', 'getFullPhoto'],
  getPeerSettings: ['appProfileManager', 'getPeerSettings', ({peerId, fresh}) => [peerId, fresh]],
  getPhotos: ['appPhotosManager', 'getUserPhotos', ({peerId, cursor = '0', limit = 20} = {}) => [peerId, cursor, limit]],
  isMusicSaved: ['appAccountManager', 'isMusicSaved'],
  saveMusic: ['appAccountManager', 'saveMusic', ({document, remove, after}) => [document, remove, after]],
  getSavedMusic: ['appProfileManager', 'getSavedMusic', ({peerId, offset, limit}) => [peerId, offset, limit]],
  dismissPeerSettingsBar: ['appProfileManager', 'hidePeerSettingsBar'],
  setMainTab: ['appProfileManager', 'setMainProfileTab'],
  setBirthday: ['appProfileManager', 'setMyBirthday'],
  setEmojiStatus: ['appProfileManager', 'setEmojiStatus'],
  suggestBirthday: ['appProfileManager', 'suggestUserBirthday'],
  setNoForwards: ['appProfileManager', 'toggleNoForwards', ({peerId, enabled, requestMessageId}) => [peerId, enabled, requestMessageId]],
  setPersonalChannel: ['appProfileManager', 'updatePersonalChannel', (channelPeerId) => [channelPeerId?.toChatId()]],
  updateOwn: ['appProfileManager', 'updateProfile', ({firstName, lastName, bio}) => [firstName, lastName, bio]],
  setMainPhoto: ['appProfileManager', 'updateProfilePhoto'],
  setUserNote: ['appProfileManager', 'updateUserNote'],
  uploadContactPhoto: ['appProfileManager', 'uploadContactProfilePhoto'],
  uploadPhoto: ['appProfileManager', 'uploadProfilePhoto'],
  getDefaultEmojiStatuses: ['appUsersManager', 'getDefaultEmojiStatuses'],
  clearRecentEmojiStatuses: ['appAccountManager', 'clearRecentEmojiStatuses'],
  getCollectibleEmojiStatuses: ['appAccountManager', 'getCollectibleEmojiStatuses', undefined, (list) => list.statuses],
  getRecentEmojiStatuses: ['appUsersManager', 'getRecentEmojiStatuses']
});

export function createProfileService(context) {
  const service = createManagerService(profileBindings, context);
  return Object.assign(service, {
    peekAvatarURL: (peerId, photo, size) =>
      requireTelegramProxy('profile.peekAvatarURL', context).getCachedAvatarURL(peerId, photo, size),
    peekFull: (peerId) => fullPeer(requireTelegramProxy('profile.peekFull', context).getCachedFullPeer(peerId)),
    peekIsAvatarCached: (peerId, size) => requireTelegramProxy('profile.peekIsAvatarCached', context).isAvatarCached(peerId, size)
  });
}
