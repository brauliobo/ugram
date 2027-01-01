import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const messagesContract = defineDomainContract({
  domain: 'messages',
  methods: {
    appendChecklist: command({feature: 'messages.checklist'}),
    cancelPending: query({feature: 'polls'}),
    canEditCaption: query({feature: 'messages.editMedia'}),
    canEdit: query({feature: 'core'}),
    canSend: query({feature: 'core'}),
    canEditFactCheck: query({feature: 'messages.factCheck'}),
    canViewReadParticipants: query({feature: 'messages.readReceipts'}),
    checkGlobalPostSearchQuota: query({feature: 'messages.search'}),
    clickSponsored: command({feature: 'ads'}),
    delete: command({feature: 'core'}),
    deleteScheduled: command({feature: 'messages.schedule'}),
    clearHistory: command({feature: 'core', params: ['{peerId, participantPeerId?, justClear?, revoke?}']}),
    edit: command({feature: 'core', params: ['{peerId, messageId, scheduled?, text?, entities?, media?, attachment?}']}),
    getDiceGame: query({feature: 'payments.stars'}),
    rollDice: command({feature: 'payments.stars'}),
    sendMedia: command({
      feature: 'core',
      params: [
        '{peerId, files: Attachment[], caption?, entities?, replyTo?, threadId?, isMedia?, ' +
        'isVoiceMessage?, isRoundMessage?, duration?, width?, height?, waveform?, thumb?}'
      ],
      description: 'Attachment = {file: Blob | Photo | Document, width?, height?, duration?, spoiler?}. ' +
        'File details override send options. Send in order with caption and entities on the first item.'
    }),
    setPinned: command({feature: 'messages.pin', params: ['{peerId, messageId, pinned, silent?, oneSide?}']}),
    exportLink: command({feature: 'messages.links'}),
    getReplyTarget: query({feature: 'core'}),
    forward: command({feature: 'messages.forward'}),
    getEphemeralHistory: query({feature: 'messages.ephemeral'}),
    getExtendedMedia: query({feature: 'messages.paidMedia'}),
    getFactCheck: query({feature: 'messages.factCheck'}),
    get: query({feature: 'core', params: ['{peerId, messageId?, messageIds?, fresh?}'], returns: 'Message? | Message[]'}),
    getHistory: query({
      feature: 'core',
      params: ['{peerId, threadId?, beforeId?, afterId?, aroundId?, inclusive?, offsetDate?, oldestFirst?, limit?, query?, filter?}'],
      returns: 'HistoryPage'
    }),
    getAuthor: query({feature: 'chats.admin'}),
    getReactionsAndReadParticipants: query({feature: 'messages.readReceipts'}),
    getReadState: query({feature: 'core', params: ['{peerId, threadId?}'], returns: 'ReadState'}),
    markRead: command({
      feature: 'core',
      params: ['{peerId, threadId?, monoforumThreadId?, maxMessageId?, messageIds?, force?}']
    }),
    getReadParticipants: query({feature: 'messages.readReceipts'}),
    getAlbum: query({feature: 'messages.albums'}),
    getOutboxReadDate: query({feature: 'messages.readReceipts'}),
    getPinned: query({feature: 'messages.pin'}),
    getPinnedCount: query({feature: 'messages.pin'}),
    getRichPage: query({feature: 'messages.links'}),
    getScheduled: query({
      feature: 'messages.schedule',
      params: ['{peerId, messageIds?, cachedOnly?}'],
      returns: 'MessageId[] or Message[] for requested IDs'
    }),
    getSearchCounters: query({feature: 'messages.search'}),
    getMediaPositions: query({feature: 'messages.search'}),
    searchSentMedia: query({feature: 'messages.search'}),
    getSearchCalendar: query({feature: 'messages.search'}),
    getSponsored: query({feature: 'ads'}),
    getTranscriptionState: query({feature: 'messages.transcribe'}),
    getUploadState: query({
      feature: 'files.upload',
      params: ['{peerId, messageId, uploadId, scheduled?}'],
      returns: '{pending: boolean, progress?: {done: number, total: number}, error?: string}'
    }),
    getWebPage: query({
      feature: 'messages.links',
      params: ['{url, preview?}'],
      returns: 'WebPage | undefined when the link has no preview'
    }),
    hidePinnedBar: command({feature: 'messages.pin'}),
    recordViews: command({feature: 'messages.views'}),
    peek: peek({feature: 'core'}),
    peekAlbum: peek({feature: 'messages.albums'}),
    rateTranscription: command({feature: 'messages.transcribe'}),
    report: command({feature: 'messages.report'}),
    reportMusicListen: command({feature: 'profile.savedMusic'}),
    reportReadMetrics: command({feature: 'messages.readReceipts'}),
    blockReplyAuthor: command({feature: 'users.block'}),
    reportProfile: command({feature: 'messages.report'}),
    reportProfilePhoto: command({feature: 'messages.report'}),
    reportSpam: command({feature: 'messages.report'}),
    reportSpamMessages: command({feature: 'messages.report'}),
    reportSponsored: command({feature: 'ads'}),
    retryEphemeral: command({feature: 'messages.ephemeral'}),
    searchCached: query({
      feature: 'messages.search',
      params: ['{peerId, threadId?, fromPeerId?, query?, filter?, savedReaction?, minDate?, maxDate?, beforeId?, limit?}'],
      returns: 'HistoryPage'
    }),
    sendContact: command({feature: 'messages.contactCard'}),
    getLiveLocations: query({feature: 'messages.location'}),
    sendLiveLocation: command({feature: 'messages.location'}),
    sendLocation: command({feature: 'messages.location'}),
    sendChecklist: command({feature: 'messages.checklist'}),
    sendSavedMusic: command({feature: 'profile.savedMusic'}),
    sendStory: command({feature: 'stories'}),
    sendScheduledNow: command({feature: 'messages.schedule'}),
    sendText: command({feature: 'core'}),
    setTyping: command({feature: 'core'}),
    transcribeAudio: command({feature: 'messages.transcribe'}),
    unpinAll: command({feature: 'messages.pin'}),
    updateFactCheck: command({feature: 'messages.factCheck'}),
    toggleChecklistItems: command({feature: 'messages.checklist'}),
    viewSponsored: command({feature: 'ads'}),
    getTypings: query({feature: 'core'})
  }
});
