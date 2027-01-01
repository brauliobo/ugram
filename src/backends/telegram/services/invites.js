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
  const service = createManagerService(invitesBindings, context);
  const rawGetAdmins = service.getAdmins;
  const rawEdit = service.edit;
  return Object.assign(service, {
    getAdmins: async(peerId) => {
      const result = await rawGetAdmins(peerId);
      return (result?.admins || []).map((admin) => ({
        peerId: admin.admin_id.toPeerId(false),
        invitesCount: admin.invites_count,
        revokedInvitesCount: admin.revoked_invites_count
      }));
    },
    edit: async(params) => {
      const result = await rawEdit(params);
      return {
        invite: result?.invite,
        replacement: result?.new_invite
      };
    }
  });
}
