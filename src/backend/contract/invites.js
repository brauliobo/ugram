import {defineDomainContract, command, query} from './declare';

export const invitesContract = defineDomainContract({
  domain: 'invites',
  methods: {
    check: query({feature: 'chats.invites'}),
    delete: command({feature: 'chats.invites'}),
    deleteAllRevoked: command({feature: 'chats.invites'}),
    edit: command({feature: 'chats.invites', returns: 'InviteEditResult'}),
    create: command({feature: 'chats.invites'}),
    getAdmins: query({feature: 'chats.invites', returns: 'AdminInviteSummary[]'}),
    getImporters: query({feature: 'chats.invites', returns: 'InviteImportersPage'}),
    list: query({feature: 'chats.invites'}),
    reviewJoinRequest: command({feature: 'chats.invites'}),
    join: command({feature: 'chats.invites'}),
    requestJoinWebView: command({feature: 'chats.invites'}),
    setJoinRequestRequired: command({feature: 'chats.invites'}),
    setJoinToSend: command({feature: 'chats.invites'})
  }
});
