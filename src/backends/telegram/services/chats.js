import {fromAdminLogs, fromParticipant, toMember, toParticipantsFilter} from '../participants';
import {toAdminRights, toRestrictions} from '../rights';
import {createManagerService} from '../transport';

function missingInvitees(invitees) {
  return invitees.map(({user_id, pFlags}) => ({
    peerId: user_id.toPeerId(false),
    premiumRequiredForPm: !!pFlags.premium_required_for_pm,
    premiumWouldAllowInvite: !!pFlags.premium_would_allow_invite
  }));
}

export const chatsBindings = Object.freeze({
  reportIncorrectRemoval: ['appChatsManager', 'reportAntiSpamFalsePositive', (peerId, messageId) => [peerId.toChatId(), messageId]],
  getOnlineCount: ['appProfileManager', 'getOnlines', (peerId) => [peerId.toChatId()]],
  addMembers: ['appChatsManager', 'addMembers', ({peerId, memberIds, historyLimit}) => [peerId.toChatId(), memberIds, historyLimit], missingInvitees],
  canTransferOwnership: ['appChatsManager', 'canTransferOwnership', (peerId) => [peerId.toChatId()]],
  clearMemberRestrictions: ['appChatsManager', 'clearChannelParticipantBannedRights', (peerId, member) => [peerId.toChatId(), toMember(member)]],
  create: [
    'appChatsManager', 'createChat',
    ({title, memberIds}) => [title, memberIds.map((id) => id.toUserId())],
    ({chatId, missingInvitees: missing}) => ({peerId: chatId.toPeerId(true), missingInvitees: missingInvitees(missing)})
  ],
  delete: ['appChatsManager', 'delete', (peerId) => [peerId.toChatId()]],
  editAbout: ['appChatsManager', 'editAbout', (peerId, about) => [peerId.toChatId(), about]],
  editAdmin: [
    'appChatsManager', 'editAdmin',
    ({peerId, member, rights, rank}) => [peerId.toChatId(), toMember(member), toAdminRights(rights), rank],
    ({id, participant}) => ({peerId: id.toPeerId(true), participant: fromParticipant(participant)})
  ],
  editBanned: ['appChatsManager', 'editBanned', ({peerId, member, restrictions}) => [peerId.toChatId(), toMember(member), toRestrictions(restrictions)]],
  transferOwnership: ['appChatsManager', 'transferOwnership', ({peerId, newOwnerPeerId, password, leave}) => [peerId.toChatId(), newOwnerPeerId.toUserId(), password, leave]],
  editDefaultPermissions: ['appChatsManager', 'editChatDefaultBannedRights', (peerId, restrictions) => [peerId.toChatId(), toRestrictions(restrictions)]],
  editLocation: ['appChatsManager', 'editLocation', (peerId, location) => [peerId.toChatId(), location]],
  editMemberRank: ['appChatsManager', 'editParticipantRank', ({peerId, memberPeerId, rank}) => [peerId.toChatId(), memberPeerId, rank]],
  editPhoto: ['appChatsManager', 'editPhoto', (peerId, photo) => [peerId.toChatId(), photo]],
  editTitle: ['appChatsManager', 'editTitle', (peerId, title) => [peerId.toChatId(), title]],
  getAdminLogs: [
    'appChatsManager', 'getAdminLogs',
    ({peerId, query, filter, adminPeerIds, cursor, limit, backLimit}) => [{
      channelId: peerId.toChatId(), search: query, flags: filter, admins: adminPeerIds, offsetId: cursor, limit, backLimit
    }],
    fromAdminLogs
  ],
  getParticipant: [
    'appProfileManager', 'getParticipant',
    (peerId, memberPeerId) => [peerId.toChatId(), memberPeerId],
    fromParticipant
  ],
  getParticipants: [
    'appProfileManager', 'getParticipants',
    ({peerId, filter, ...options}) => [{
      id: peerId.toChatId(),
      ...options,
      ...filter && {filter: toParticipantsFilter(filter)}
    }],
    ({participants, count}) => ({participants: participants.map(fromParticipant), count})
  ],
  getNextOwnerOnLeave: ['appChatsManager', 'getFutureChatCreatorAfterLeave', (peerId) => [peerId.toChatId()]],
  removeMember: ['appChatsManager', 'removeMember', (peerId, member) => [peerId.toChatId(), toMember(member)]],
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
  getMigratedTo: ['appPeersManager', 'getPeerMigratedTo'],
  getPrimaryInviteLink: ['appProfileManager', 'getChatInviteLink', (peerId, force) => [peerId.toChatId(), force]]
});

export function createChatsService(context) {
  return createManagerService(chatsBindings, context);
}
