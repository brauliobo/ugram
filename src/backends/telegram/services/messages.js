import {createManagerService, invokeTelegramManager, requireTelegramProxy} from '../transport';
import {toTelegramRight} from '../rights';

const reportReasons = {
  spam: 'inputReportReasonSpam',
  violence: 'inputReportReasonViolence',
  pornography: 'inputReportReasonPornography',
  childAbuse: 'inputReportReasonChildAbuse',
  copyright: 'inputReportReasonCopyright',
  fake: 'inputReportReasonFake',
  illegalDrugs: 'inputReportReasonIllegalDrugs',
  personalDetails: 'inputReportReasonPersonalDetails',
  other: 'inputReportReasonOther'
};

export const messagesBindings = Object.freeze({
  appendChecklist: ['appMessagesManager', 'appendTodo'],
  canEditCaption: ['appMessagesManager', 'getMessageEditData', undefined, (result) => !!result.pFlags.caption],
  canEdit: ['appMessagesManager', 'canEditMessage'],
  canSend: ['appMessagesManager', 'canSendToPeer', ({peerId, threadId, action}) => [peerId, threadId, action === undefined ? undefined : toTelegramRight(action)]],
  canEditFactCheck: ['appMessagesManager', 'canUpdateFactCheck'],
  canViewReadParticipants: ['appMessagesManager', 'canViewMessageReadParticipants'],
  cancelPending: ['appMessagesManager', 'cancelPendingMessage'],
  checkGlobalPostSearchQuota: ['appMessagesManager', 'checkSearchPostsFlood'],
  clickSponsored: ['appMessagesManager', 'clickSponsoredMessage'],
  delete: ['appMessagesManager', 'deleteMessages', ({peerId, messageIds, forEveryone}) => [peerId, messageIds, forEveryone]],
  deleteScheduled: ['appMessagesManager', 'deleteScheduledMessages'],
  edit: ['appMessagesManager', 'editById'],
  sendMedia: ['appMessagesManager', 'sendGrouped', ({files, ...options}) => [{...options, sendFileDetails: files}]],
  setPinned: ['appMessagesManager', 'updatePinnedMessage',
    ({peerId, messageId, pinned, silent, oneSide}) => [peerId, messageId, !pinned, silent, oneSide]],
  exportLink: ['appMessagesManager', 'exportMessageLink', ({messageId, ...rest}) => [{...rest, mid: messageId}]],
  getReplyTarget: ['appMessagesManager', 'fetchMessageReplyTo'],
  forward: ['appMessagesManager', 'forwardMessages'],
  getEphemeralHistory: ['appMessagesManager', 'getEphemeralHistory'],
  getExtendedMedia: ['appMessagesManager', 'getExtendedMedia'],
  getFactCheck: ['appMessagesManager', 'getFactCheck'],
  getAuthor: ['appMessagesManager', 'getMessageAuthor', (peerId, messageId) => [peerId.toChatId(), messageId]],
  getReactionsAndReadParticipants: ['appMessagesManager', 'getMessageReactionsListAndReadParticipants', ({message, limit, reaction, cursor, skipReadParticipants, skipReactions}) => [message, limit, reaction, cursor, skipReadParticipants, skipReactions]],
  getReadState: ['appMessagesManager', 'getReadState'],
  markRead: ['appMessagesManager', 'markRead'],
  getReadParticipants: ['appMessagesManager', 'getMessageReadParticipants'],
  getAlbum: ['appMessagesManager', 'getMessagesByGroupedId'],
  getOutboxReadDate: ['appMessagesManager', 'getOutboxReadDate'],
  getPinned: ['appMessagesManager', 'getPinnedMessage'],
  getPinnedCount: ['appMessagesManager', 'getPinnedMessagesCount'],
  getRichPage: ['appMessagesManager', 'getRichMessage'],
  getScheduled: ['appMessagesManager', 'listScheduled'],
  getSearchCounters: ['appMessagesManager', 'getSearchCounters', ({peerId, filters, canCache, threadId}) => [peerId, filters, canCache, threadId]],
  getMediaPositions: ['appMessagesManager', 'getSearchResultsPositions'],
  searchSentMedia: ['appMessagesManager', 'searchSentMedia', undefined, ({messages}) => ({
    messages, history: messages.map((message) => message.mid), count: messages.length, isEnd: {top: true}
  })],
  getSearchCalendar: ['appMessagesManager', 'getSearchResultsCalendar', ({cursor, ...rest}) => [{...rest, offsetId: cursor}]],
  getSponsored: ['appMessagesManager', 'getSponsoredMessage'],
  getTranscriptionState: ['appMessagesManager', 'getTranscriptionState'],
  getUploadState: ['appMessagesManager', 'getUploadState'],
  hidePinnedBar: ['appMessagesManager', 'hidePinnedMessages'],
  recordViews: ['appMessagesManager', 'incrementMessageViews'],
  rateTranscription: ['appMessagesManager', 'rateTranscribedAudio'],
  report: ['appMessagesManager', 'reportMessages', ({peerId, messageIds, option, comment}) => [peerId, messageIds, option, comment]],
  reportMusicListen: ['appMessagesManager', 'reportMusicListen'],
  reportReadMetrics: ['appMessagesManager', 'reportReadMetrics'],
  blockReplyAuthor: ['appMessagesManager', 'blockFromReplies', ({messageId, ...choices}) => [messageId, choices]],
  reportProfile: ['appAccountManager', 'reportPeer', ({peerId, reason, comment}) => [
    peerId, {_: reportReasons[reason]}, comment
  ]],
  reportProfilePhoto: ['appAccountManager', 'reportProfilePhoto', ({peerId, photo, reason, comment}) => [
    peerId, photo, {_: reportReasons[reason]}, comment
  ]],
  reportSpam: ['appMessagesManager', 'reportSpam'],
  reportSpamMessages: ['appMessagesManager', 'reportSpamMessages', ({peerId, participantPeerId, messageIds}) => [peerId, participantPeerId, messageIds]],
  reportSponsored: ['appMessagesManager', 'reportSponsoredMessage'],
  retryEphemeral: ['appMessagesManager', 'retryEphemeralMessage'],
  searchCached: ['appMessagesManager', 'searchLocalMessages',
    ({filter, beforeId, ...query}) => [{...query, inputFilter: filter, offsetId: beforeId}]],
  sendContact: ['appMessagesManager', 'sendContact', ({payment, ...rest}) => [{...rest, confirmedPaymentResult: payment}]],
  getLiveLocations: ['appMessagesManager', 'getRecentLocations', undefined, ({messages}) => messages],
  sendLiveLocation: ['appMessagesManager', 'sendLiveLocation'],
  sendLocation: ['appMessagesManager', 'sendLocation'],
  sendChecklist: ['appMessagesManager', 'sendOther'],
  sendSavedMusic: ['appMessagesManager', 'sendOther'],
  sendStory: ['appMessagesManager', 'sendOther'],
  sendScheduledNow: ['appMessagesManager', 'sendScheduledMessages'],
  getDiceGame: ['appGamesManager', 'getEmojiGameInfo'],
  rollDice: ['appGamesManager', 'rollDice'],
  sendText: ['appMessagesManager', 'sendText'],
  setTyping: ['appMessagesManager', 'setTyping', ({peerId, action, force, threadId}) => [peerId, action, force, threadId]],
  transcribeAudio: ['appMessagesManager', 'transcribeAudio'],
  unpinAll: ['appMessagesManager', 'unpinAllMessages'],
  updateFactCheck: ['appMessagesManager', 'updateFactCheck', ({peerId, messageId, text}) => [peerId, messageId, text]],
  toggleChecklistItems: ['appMessagesManager', 'updateTodo'],
  viewSponsored: ['appMessagesManager', 'viewSponsoredMessage'],
  getTypings: ['appProfileManager', 'getPeerTypings']
});

export function createMessagesService(context) {
  const service = createManagerService(messagesBindings, context);
  return Object.assign(service, {
    getHistory({beforeId, afterId, aroundId, inclusive, oldestFirst, filter, limit = 50, ...query}) {
      const options = {...query, limit, inputFilter: filter};
      if(query.offsetDate !== undefined) {
        options.addOffset = -Math.floor(limit / 2);
        return invokeTelegramManager('appMessagesManager', 'requestHistory', [options], context);
      }
      options.offsetId = oldestFirst ? 1 : aroundId ?? afterId ?? beforeId;
      options.includeOffset = afterId !== undefined ? !inclusive : inclusive;
      if(oldestFirst || afterId !== undefined) options.addOffset = -limit;
      else if(aroundId !== undefined) options.addOffset = -Math.floor(limit / 2);
      return invokeTelegramManager('appMessagesManager', 'getHistory', [options], context);
    },
    clearHistory(options) {
      const method = options.participantPeerId === undefined ? 'flushHistory' : 'doFlushHistory';
      return invokeTelegramManager('appMessagesManager', method, [options], context);
    },
    async getWebPage({url, preview}) {
      try {
        return await invokeTelegramManager('appWebPagesManager', preview ? 'getWebPagePreview' : 'getWebPage', [url], context);
      } catch(error) {
        if(error.type !== 'WEBPAGE_NOT_FOUND') throw error;
        return undefined;
      }
    },
    get({peerId, messageId, messageIds, fresh}) {
      if(messageIds) {
        const method = fresh ? 'reloadMessages' : 'getMessagesByPeer';
        return invokeTelegramManager('appMessagesManager', method, [peerId, messageIds], context);
      }
      const method = fresh ? 'reloadMessage' : 'getMessageByPeer';
      return invokeTelegramManager('appMessagesManager', method, [peerId, messageId], context);
    },
    peek: (peerId, messageId) =>
      requireTelegramProxy('messages.peek', context).getMessageByPeer(peerId, messageId),
    peekAlbum: (groupedId) =>
      requireTelegramProxy('messages.peekAlbum', context).getMessagesByGroupedId(groupedId)
  });
}
