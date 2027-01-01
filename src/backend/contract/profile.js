import {defineDomainContract, command, peek, query} from './declare';

export const profileContract = defineDomainContract({
  domain: 'profile',
  methods: {
    clearFallbackPhoto: command({feature: 'profile.photos'}),
    deletePhotos: command({feature: 'profile.photos'}),
    downloadAvatar: command({feature: 'core'}),
    getFull: query({feature: 'core'}),
    getPersonalChannelCandidates: query({feature: 'profile.edit'}),
    getAvatarVideoStartTs: query({feature: 'profile.photos'}),
    getChannelParticipant: query({feature: 'chats.admin'}),
    getChannelParticipants: query({feature: 'chats.admin'}),
    getFullPhoto: query({feature: 'profile.photos'}),
    getParticipant: query({feature: 'chats.admin'}),
    getParticipants: query({feature: 'chats.admin'}),
    getPeerSettings: query({feature: 'profile.edit'}),
    getPhotos: query({feature: 'profile.photos'}),
    getSavedMusic: query({feature: 'profile.savedMusic'}),
    dismissPeerSettingsBar: command({feature: 'profile.edit'}),
    peekAvatarURL: peek({feature: 'core'}),
    peekFull: peek({feature: 'core'}),
    peekIsAvatarCached: peek({feature: 'core'}),
    setMainTab: command({feature: 'profile.edit'}),
    setBirthday: command({feature: 'profile.edit'}),
    setEmojiStatus: command({feature: 'users.emojiStatus'}),
    suggestBirthday: command({feature: 'profile.edit'}),
    setNoForwards: command({feature: 'profile.edit'}),
    setPersonalChannel: command({feature: 'profile.edit'}),
    updateOwn: command({feature: 'profile.edit'}),
    setMainPhoto: command({feature: 'profile.photos'}),
    setUserNote: command({feature: 'users.notes'}),
    uploadContactPhoto: command({feature: 'profile.photos'}),
    uploadPhoto: command({feature: 'profile.photos'}),
    getDefaultEmojiStatuses: query({feature: 'users.emojiStatus'}),
    getRecentEmojiStatuses: query({feature: 'users.emojiStatus'})
  }
});
