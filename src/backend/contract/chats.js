import {defineDomainContract, command, query} from './declare';

export const chatsContract = defineDomainContract({
  domain: 'chats',
  methods: {
    addMembers: command({feature: 'chats.groups', params: ['{peerId, memberIds, historyLimit?}'], returns: 'MissingInvitee[]'}),
    canTransferOwnership: query({feature: 'chats.admin'}),
    clearMemberRestrictions: command({feature: 'chats.admin'}),
    create: command({feature: 'chats.groups'}),
    delete: command({feature: 'chats.admin'}),
    editAbout: command({feature: 'chats.admin'}),
    editAdmin: command({feature: 'chats.admin'}),
    editBanned: command({feature: 'chats.admin'}),
    transferOwnership: command({feature: 'chats.admin', params: ['{peerId, newOwnerPeerId, password, leave?}'], returns: 'void'}),
    editDefaultPermissions: command({feature: 'chats.admin'}),
    editLocation: command({feature: 'chats.admin'}),
    editMemberRank: command({feature: 'chats.admin'}),
    editPhoto: command({feature: 'chats.admin'}),
    editTitle: command({feature: 'core'}),
    getAdminLogs: query({feature: 'chats.admin'}),
    getNextOwnerOnLeave: query({feature: 'chats.admin'}),
    removeMember: command({feature: 'chats.admin', params: ['peerId', 'member'], returns: 'void'}),
    leave: command({feature: 'chats.groups'}),
    migrateToSupergroup: command({feature: 'chats.admin'}),
    resolveChannel: query({feature: 'chats.channels'}),
    setBoostsToUnblock: command({feature: 'chats.admin'}),
    setAvailableReactions: command({feature: 'chats.admin'}),
    setStickerSet: command({feature: 'chats.admin'}),
    setAntiSpam: command({feature: 'chats.admin'}),
    setAutotranslation: command({feature: 'chats.admin'}),
    setParticipantsHidden: command({feature: 'chats.admin'}),
    setPreHistoryHidden: command({feature: 'chats.admin'}),
    setSignatures: command({feature: 'chats.admin'}),
    setSlowMode: command({feature: 'chats.admin'}),
    setColor: command({feature: 'chats.admin'}),
    getMigratedTo: query({feature: 'chats.admin'}),
    getPrimaryInviteLink: query({feature: 'chats.invites'})
  }
});
