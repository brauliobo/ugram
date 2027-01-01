import {createManagerService, invokeTelegramManager, requireTelegramProxy} from '../transport';
import {toTelegramRight} from '../rights';
import {toTelegramSearchFilter} from '../model/input/search';

export const messagesBindings = Object.freeze({
  appendChecklist: ['appMessagesManager', 'appendTodo'],
  canDeleteMessage: ['appMessagesManager', 'canDeleteMessage'],
  canEdit: ['appMessagesManager', 'canEditMessage'],
  canForward: ['appMessagesManager', 'canForward'],
  canSend: ['appMessagesManager', 'canSendToPeer', ({peerId, threadId, action}) => [peerId, threadId, action === undefined ? undefined : toTelegramRight(action)]],
  canEditFactCheck: ['appMessagesManager', 'canUpdateFactCheck'],
  canViewReadParticipants: ['appMessagesManager', 'canViewMessageReadParticipants'],
  cancelPending: ['appMessagesManager', 'cancelPendingMessage'],
  cantForwardDeleteMids: ['appMessagesManager', 'cantForwardDeleteMids'],
  checkGlobalPostSearchQuota: ['appMessagesManager', 'checkSearchPostsFlood'],
  clickSponsored: ['appMessagesManager', 'clickSponsoredMessage'],
  deleteMessageFromHistoryStorage: ['appMessagesManager', 'deleteMessageFromHistoryStorage'],
  delete: ['appMessagesManager', 'deleteMessages', ({peerId, messageIds, forEveryone}) => [peerId, messageIds, forEveryone]],
  deleteScheduled: ['appMessagesManager', 'deleteScheduledMessages'],
  edit: ['appMessagesManager', 'editById'],
  sendMedia: ['appMessagesManager', 'sendGrouped', ({files, ...options}) => [{...options, sendFileDetails: files}]],
  setPinned: ['appMessagesManager', 'updatePinnedMessage',
    ({peerId, messageId, pinned, silent, oneSide}) => [peerId, messageId, !pinned, silent, oneSide]],
  exportLink: ['appMessagesManager', 'exportMessageLink', ({messageId, ...rest}) => [{...rest, mid: messageId}]],
  getReplyTarget: ['appMessagesManager', 'fetchMessageReplyTo'],
  filterCachedMessages: ['appMessagesManager', 'filterMessagesByInputFilterFromStorage', (kind, history, storage, limit) => [toTelegramSearchFilter(kind), history, storage, limit]],
  forward: ['appMessagesManager', 'forwardMessages'],
  generateFakeAvatarMessage: ['appMessagesManager', 'generateFakeAvatarMessage'],
  getEphemeralHistory: ['appMessagesManager', 'getEphemeralHistory'],
  getExtendedMedia: ['appMessagesManager', 'getExtendedMedia'],
  getFactCheck: ['appMessagesManager', 'getFactCheck'],
  getFirstMessageToEdit: ['appMessagesManager', 'getFirstMessageToEdit'],
  getGroupedText: ['appMessagesManager', 'getGroupedText'],
  getGroupsFirstMessage: ['appMessagesManager', 'getGroupsFirstMessage'],
  getAuthor: ['appMessagesManager', 'getMessageAuthor', (peerId, messageId) => [peerId.toChatId(), messageId]],
  getReactionsAndReadParticipants: ['appMessagesManager', 'getMessageReactionsListAndReadParticipants', ({message, limit, reaction, cursor, skipReadParticipants, skipReactions}) => [message, limit, reaction, cursor, skipReadParticipants, skipReactions]],
  getReadState: ['appMessagesManager', 'getReadState'],
  markRead: ['appMessagesManager', 'markRead'],
  getReadParticipants: ['appMessagesManager', 'getMessageReadParticipants'],
  getMessageWithCommentReplies: ['appMessagesManager', 'getMessageWithCommentReplies'],
  getMessageWithReplies: ['appMessagesManager', 'getMessageWithReplies'],
  getMessagesByGroupedId: ['appMessagesManager', 'getMessagesByGroupedId'],
  getMidsByGroupedId: ['appMessagesManager', 'getMidsByGroupedId'],
  getMidsByMessage: ['appMessagesManager', 'getMidsByMessage'],
  getOutboxReadDate: ['appMessagesManager', 'getOutboxReadDate'],
  getPinned: ['appMessagesManager', 'getPinnedMessage'],
  getPinnedCount: ['appMessagesManager', 'getPinnedMessagesCount'],
  getRichPage: ['appMessagesManager', 'getRichMessage'],
  getScheduled: ['appMessagesManager', 'listScheduled'],
  getSearchCounters: ['appMessagesManager', 'getSearchCounters', ({peerId, filters, canCache, threadId}) => [peerId, filters, canCache, threadId]],
  getSearchCalendar: ['appMessagesManager', 'getSearchResultsCalendar', ({cursor, ...rest}) => [{...rest, offsetId: cursor}]],
  getSponsored: ['appMessagesManager', 'getSponsoredMessage'],
  getTranscriptionState: ['appMessagesManager', 'getTranscriptionState'],
  getUploadPromise: ['appMessagesManager', 'getUploadPromise'],
  getWebPagePreview: ['appWebPagesManager', 'getWebPagePreview'],
  hidePinnedBar: ['appMessagesManager', 'hidePinnedMessages'],
  recordViews: ['appMessagesManager', 'incrementMessageViews'],
  isMessageUnread: ['appMessagesManager', 'isMessageUnread'],
  rateTranscription: ['appMessagesManager', 'rateTranscribedAudio'],
  report: ['appMessagesManager', 'reportMessages', ({peerId, messageIds, option, comment}) => [peerId, messageIds, option, comment]],
  reportMusicListen: ['appMessagesManager', 'reportMusicListen'],
  reportReadMetrics: ['appMessagesManager', 'reportReadMetrics'],
  reportSpam: ['appMessagesManager', 'reportSpam'],
  reportSpamMessages: ['appMessagesManager', 'reportSpamMessages', ({peerId, participantPeerId, messageIds}) => [peerId, participantPeerId, messageIds]],
  reportSponsored: ['appMessagesManager', 'reportSponsoredMessage'],
  retryEphemeral: ['appMessagesManager', 'retryEphemeralMessage'],
  saveLogsMessage: ['appMessagesManager', 'saveLogsMessage'],
  saveMessages: ['appMessagesManager', 'saveMessages'],
  searchLocalMessages: ['appMessagesManager', 'searchLocalMessages'],
  sendContact: ['appMessagesManager', 'sendContact', ({payment, ...rest}) => [{...rest, confirmedPaymentResult: payment}]],
  sendLiveLocation: ['appMessagesManager', 'sendLiveLocation'],
  sendLocation: ['appMessagesManager', 'sendLocation'],
  sendChecklist: ['appMessagesManager', 'sendOther'],
  sendSavedMusic: ['appMessagesManager', 'sendOther'],
  sendStory: ['appMessagesManager', 'sendOther'],
  sendScheduledNow: ['appMessagesManager', 'sendScheduledMessages'],
  sendText: ['appMessagesManager', 'sendText'],
  setDraft: ['appDraftsManager', 'setDraft'],
  setTyping: ['appMessagesManager', 'setTyping', ({peerId, action, force, threadId}) => [peerId, action, force, threadId]],
  syncDraft: ['appDraftsManager', 'syncDraft'],
  transcribeAudio: ['appMessagesManager', 'transcribeAudio'],
  unpinAll: ['appMessagesManager', 'unpinAllMessages'],
  updateFactCheck: ['appMessagesManager', 'updateFactCheck', ({peerId, messageId, text}) => [peerId, messageId, text]],
  updateMessage: ['appMessagesManager', 'updateMessage'],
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
    async getWebPage(url) {
      try {
        return await invokeTelegramManager('appWebPagesManager', 'getWebPage', [url], context);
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
    peekGroupsFirstMessage: (message) =>
      requireTelegramProxy('messages.peekGroupsFirstMessage').getGroupsFirstMessage(message),
    peek: (peerId, messageId) =>
      requireTelegramProxy('messages.peek').getMessageByPeer(peerId, messageId),
    peekMessagesByGroupedId: (groupedId) =>
      requireTelegramProxy('messages.peekMessagesByGroupedId').getMessagesByGroupedId(groupedId),
    peekMidsByGroupedId: (groupedId, sort = 'asc') =>
      requireTelegramProxy('messages.peekMidsByGroupedId').getMidsByGroupedId(groupedId, sort)
  });
}
