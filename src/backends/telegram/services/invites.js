import {createManagerService} from '../transport';

export const invitesBindings = Object.freeze({
  check: ['appChatInvitesManager', 'checkChatInvite'],
  delete: ['appChatInvitesManager', 'deleteExportedChatInvite', (peerId, link) => [peerId.toChatId(), link]],
  deleteAllRevoked: ['appChatInvitesManager', 'deleteRevokedExportedChatInvites', (peerId, adminPeerId) => [peerId.toChatId(), adminPeerId]],
  edit: ['appChatInvitesManager', 'editExportedChatInvite', ({peerId, ...rest}) => [{...rest, chatId: peerId.toChatId()}]],
  create: ['appChatInvitesManager', 'exportChatInvite', ({peerId, ...rest}) => [{...rest, chatId: peerId.toChatId()}]],
  getAdmins: ['appChatInvitesManager', 'getAdminsWithInvites', (peerId) => [peerId.toChatId()]],
  getImporters: ['appChatInvitesManager', 'getChatInviteImporters', ({peerId, offsetPeerId, query, ...rest}) => [{...rest, chatId: peerId.toChatId(), offsetUserId: offsetPeerId, q: query}]],
  list: ['appChatInvitesManager', 'getExportedChatInvites', ({peerId, adminPeerId, ...rest}) => [{...rest, chatId: peerId.toChatId(), adminId: adminPeerId}]],
  reviewJoinRequest: ['appChatsManager', 'hideChatJoinRequest', ({peerId, userPeerId, approved}) => [peerId.toChatId(), userPeerId, approved]],
  join: ['appChatInvitesManager', 'importChatInvite'],
  requestJoinWebView: ['appChatInvitesManager', 'requestChatJoinWebView'],
  setJoinRequestRequired: ['appChatsManager', 'toggleJoinRequest', ({peerId, enabled, options}) => [peerId.toChatId(), enabled, options]],
  setJoinToSend: ['appChatsManager', 'toggleJoinToSend', (peerId, enabled) => [peerId.toChatId(), enabled]]
});

export function createInvitesService(context) {
  return createManagerService(invitesBindings, context);
}
