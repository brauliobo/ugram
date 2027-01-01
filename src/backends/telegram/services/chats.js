import {createManagerService, requireTelegramProxy} from '../transport';
import {toTelegramRight} from '../rights';

export const chatsBindings = Object.freeze({
  addChatUser: ['appChatsManager', 'addChatUser'],
  addToChat: ['appChatsManager', 'addToChat'],
  canManageDirectMessages: ['appChatsManager', 'canManageDirectMessages'],
  canTransferOwnership: ['appChatsManager', 'canTransferOwnership', (peerId) => [peerId.toChatId()]],
  checkUsername: ['appChatsManager', 'checkUsername'],
  clearMemberRestrictions: ['appChatsManager', 'clearChannelParticipantBannedRights', (peerId, memberPeerId) => [peerId.toChatId(), memberPeerId]],
  create: ['appChatsManager', 'createChat'],
  delete: ['appChatsManager', 'delete', (peerId) => [peerId.toChatId()]],
  editAbout: ['appChatsManager', 'editAbout', (peerId, about) => [peerId.toChatId(), about]],
  editAdmin: ['appChatsManager', 'editAdmin', ({peerId, memberPeerId, rights, rank, returnParticipant}) => [peerId.toChatId(), memberPeerId, rights, rank, returnParticipant]],
  editBanned: ['appChatsManager', 'editBanned', ({peerId, memberPeerId, bannedRights}) => [peerId.toChatId(), memberPeerId, bannedRights]],
  editChatCreator: ['appChatsManager', 'editChatCreator'],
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
  inviteToChannel: ['appChatsManager', 'inviteToChannel'],
  isBroadcast: ['appChatsManager', 'isBroadcast'],
  isChannel: ['appChatsManager', 'isChannel'],
  isForum: ['appChatsManager', 'isForum'],
  isMonoforum: ['appChatsManager', 'isMonoforum'],
  isPublic: ['appChatsManager', 'isPublic'],
  kickFromChannel: ['appChatsManager', 'kickFromChannel'],
  kickFromChat: ['appChatsManager', 'kickFromChat'],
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
  transferChatOwnershipAndLeave: ['appChatsManager', 'transferChatOwnershipAndLeave'],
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
