import {createManagerService, requireTelegramProxy} from '../transport';
import {toTelegramRight} from '../rights';

function missingInvitees(invitees) {
  return invitees.map(({user_id, pFlags}) => ({
    peerId: user_id.toPeerId(false),
    premiumRequiredForPm: !!pFlags.premium_required_for_pm,
    premiumWouldAllowInvite: !!pFlags.premium_would_allow_invite
  }));
}

export const chatsBindings = Object.freeze({
  addMembers: ['appChatsManager', 'addMembers', ({peerId, memberIds, historyLimit}) => [peerId.toChatId(), memberIds, historyLimit], missingInvitees],
  canTransferOwnership: ['appChatsManager', 'canTransferOwnership', (peerId) => [peerId.toChatId()]],
  checkUsername: ['appChatsManager', 'checkUsername'],
  clearMemberRestrictions: ['appChatsManager', 'clearChannelParticipantBannedRights', (peerId, memberPeerId) => [peerId.toChatId(), memberPeerId]],
  create: ['appChatsManager', 'createChat', undefined, ({chatId, missingInvitees: missing}) => ({chatId, missingInvitees: missingInvitees(missing)})],
  delete: ['appChatsManager', 'delete', (peerId) => [peerId.toChatId()]],
  editAbout: ['appChatsManager', 'editAbout', (peerId, about) => [peerId.toChatId(), about]],
  editAdmin: ['appChatsManager', 'editAdmin', ({peerId, memberPeerId, rights, rank, returnParticipant}) => [peerId.toChatId(), memberPeerId, rights, rank, returnParticipant]],
  editBanned: ['appChatsManager', 'editBanned', ({peerId, memberPeerId, bannedRights}) => [peerId.toChatId(), memberPeerId, bannedRights]],
  transferOwnership: ['appChatsManager', 'transferOwnership', ({peerId, newOwnerPeerId, password, leave}) => [peerId.toChatId(), newOwnerPeerId.toUserId(), password, leave]],
  editDefaultPermissions: ['appChatsManager', 'editChatDefaultBannedRights', (peerId, bannedRights) => [peerId.toChatId(), bannedRights]],
  editLocation: ['appChatsManager', 'editLocation', (peerId, location) => [peerId.toChatId(), location]],
  editMemberRank: ['appChatsManager', 'editParticipantRank', ({peerId, memberPeerId, rank}) => [peerId.toChatId(), memberPeerId, rank]],
  editPhoto: ['appChatsManager', 'editPhoto', (peerId, photo) => [peerId.toChatId(), photo]],
  editTitle: ['appChatsManager', 'editTitle', (peerId, title) => [peerId.toChatId(), title]],
  getAdminLogs: ['appChatsManager', 'getAdminLogs', ({peerId, query, filter, adminPeerIds, cursor, ...rest}) => [{...rest, channelId: peerId.toChatId(), search: query, flags: filter, admins: adminPeerIds, offsetId: cursor}]],
  getChat: ['appChatsManager', 'getChat'],
  getNextOwnerOnLeave: ['appChatsManager', 'getFutureChatCreatorAfterLeave', (peerId) => [peerId.toChatId()]],
  getStarsAmount: ['appChatsManager', 'getStarsAmount'],
  hasChat: ['appChatsManager', 'hasChat'],
  hasRights: ['appChatsManager', 'hasRights', (chatId, action, ...rest) => [chatId, toTelegramRight(action), ...rest]],
  isBroadcast: ['appChatsManager', 'isBroadcast'],
  isChannel: ['appChatsManager', 'isChannel'],
  isForum: ['appChatsManager', 'isForum'],
  isMonoforum: ['appChatsManager', 'isMonoforum'],
  isPublic: ['appChatsManager', 'isPublic'],
  removeMember: ['appChatsManager', 'removeMember', (peerId, member) => [peerId.toChatId(), member]],
  leave: ['appChatsManager', 'leave', (peerId) => [peerId.toChatId()]],
  migrateToSupergroup: ['appChatsManager', 'migrateChat', (peerId) => [peerId.toChatId()]],
  resolveChannel: ['appChatsManager', 'resolveChannel'],
  setBoostsToUnblock: ['appChatsManager', 'setBoostsToUnblockRestrictions', (peerId, boosts) => [peerId.toChatId(), boosts]],
  setAvailableReactions: ['appChatsManager', 'setChatAvailableReactions', ({peerId, reactions, options}) => [peerId.toChatId(), reactions, options]],
  setStickerSet: ['appChatsManager', 'setGroupStickerSet', ({peerId, stickerSet, isEmoji}) => [peerId.toChatId(), stickerSet, isEmoji]],
  setAntiSpam: ['appChatsManager', 'toggleAntiSpam', (peerId, enabled) => [peerId.toChatId(), enabled]],
  setAutotranslation: ['appChatsManager', 'toggleAutotranslation', (peerId, enabled) => [peerId.toChatId(), enabled]],
  setParticipantsHidden: ['appChatsManager', 'toggleParticipantsHidden', (peerId, enabled) => [peerId.toChatId(), enabled]],
  setPreHistoryHidden: ['appChatsManager', 'togglePreHistoryHidden', (peerId, enabled) => [peerId.toChatId(), enabled]],
  setSignatures: ['appChatsManager', 'toggleSignatures', ({peerId, enabled, showProfiles}) => [peerId.toChatId(), enabled, showProfiles]],
  setSlowMode: ['appChatsManager', 'toggleSlowMode', (peerId, seconds) => [peerId.toChatId(), seconds]],
  setColor: ['appChatsManager', 'updateColor', (peerId, options) => [peerId.toChatId(), options]],
  updateEmojiStatus: ['appChatsManager', 'updateEmojiStatus'],
  updateUsername: ['appChatsManager', 'updateUsername'],
  getMigratedTo: ['appPeersManager', 'getPeerMigratedTo'],
  getPrimaryInviteLink: ['appProfileManager', 'getChatInviteLink', (peerId, force) => [peerId.toChatId(), force]]
});

export function createChatsService(context) {
  const service = createManagerService(chatsBindings, context);
  service.peekChat = (chatId) => requireTelegramProxy('chats.peekChat').getChat(chatId);
  return service;
}
