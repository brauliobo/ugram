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
    getFullPhoto: query({feature: 'profile.photos'}),
    getPeerSettings: query({feature: 'profile.edit'}),
    getPhotos: query({feature: 'profile.photos'}),
    isMusicSaved: query({feature: 'profile.savedMusic', params: ['documentId']}),
    saveMusic: command({feature: 'profile.savedMusic', params: ['{document, remove?, after?}']}),
    getSavedMusic: query({feature: 'profile.savedMusic'}),
    dismissPeerSettingsBar: command({feature: 'profile.edit'}),
    peekAvatarURL: peek({feature: 'core'}),
    peekFull: peek({feature: 'core'}),
    peekIsAvatarCached: peek({feature: 'core'}),
    setMainTab: command({feature: 'profile.edit'}),
    setBirthday: command({feature: 'profile.edit'}),
    setEmojiStatus: command({feature: 'users.emojiStatus', params: ['{emojiStatus, peerId?}'], returns: 'void'}),
    suggestBirthday: command({feature: 'profile.edit'}),
    setNoForwards: command({feature: 'profile.edit'}),
    setPersonalChannel: command({feature: 'profile.edit'}),
    updateOwn: command({feature: 'profile.edit'}),
    setMainPhoto: command({feature: 'profile.photos'}),
    setUserNote: command({feature: 'users.notes'}),
    uploadContactPhoto: command({feature: 'profile.photos'}),
    uploadPhoto: command({feature: 'profile.photos'}),
    getDefaultEmojiStatuses: query({feature: 'users.emojiStatus'}),
    clearRecentEmojiStatuses: command({feature: 'users.emojiStatus'}),
    getCollectibleEmojiStatuses: query({feature: 'users.emojiStatus'}),
    getRecentEmojiStatuses: query({feature: 'users.emojiStatus'})
  }
});
