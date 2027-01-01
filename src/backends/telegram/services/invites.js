import {createManagerService} from '../transport';

export const invitesBindings = Object.freeze({
  reviewAll: ['appChatsManager', 'hideAllChatJoinRequests', ({peerId, ...options}) => [peerId.toChatId(), options]],
  getLink: ['appChatInvitesManager', 'getExportedChatInvite', (peerId, link) => [{chatId: peerId.toChatId(), link}], (result) => result.invite],
  check: ['appChatInvitesManager', 'checkChatInvite'],
  delete: ['appChatInvitesManager', 'deleteExportedChatInvite', (peerId, link) => [peerId.toChatId(), link]],
  deleteAllRevoked: ['appChatInvitesManager', 'deleteRevokedExportedChatInvites', (peerId, adminPeerId) => [peerId.toChatId(), adminPeerId]],
  edit: [
    'appChatInvitesManager',
    'editExportedChatInvite',
    ({peerId, ...rest}) => [{...rest, chatId: peerId.toChatId()}],
    (result) => ({
      invite: result.invite,
      replacement: result.new_invite
    })
  ],
  create: ['appChatInvitesManager', 'exportChatInvite', ({peerId, ...rest}) => [{...rest, chatId: peerId.toChatId()}]],
  getAdmins: [
    'appChatInvitesManager',
    'getAdminsWithInvites',
    (peerId) => [peerId.toChatId()],
    (result) => result.admins.map((admin) => ({
      peerId: admin.admin_id.toPeerId(false),
      invitesCount: admin.invites_count,
      revokedInvitesCount: admin.revoked_invites_count
    }))
  ],
  getImporters: [
    'appChatInvitesManager',
    'getChatInviteImporters',
    ({peerId, offsetPeerId, query, ...rest}) => [{...rest, chatId: peerId.toChatId(), offsetUserId: offsetPeerId, q: query}],
    (result) => ({
      items: result.importers,
      users: result.users,
      total: result.count
    })
  ],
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
