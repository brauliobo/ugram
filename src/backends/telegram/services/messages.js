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
  doFlushHistory: ['appMessagesManager', 'doFlushHistory'],
  editMessage: ['appMessagesManager', 'editMessage'],
  editMessageMedia: ['appMessagesManager', 'editMessageMedia'],
  exportLink: ['appMessagesManager', 'exportMessageLink', ({messageId, ...rest}) => [{...rest, mid: messageId}]],
  getReplyTarget: ['appMessagesManager', 'fetchMessageReplyTo'],
  fillConversations: ['appMessagesManager', 'fillConversations'],
  filterCachedMessages: ['appMessagesManager', 'filterMessagesByInputFilterFromStorage', (kind, history, storage, limit) => [toTelegramSearchFilter(kind), history, storage, limit]],
  flushHistory: ['appMessagesManager', 'flushHistory'],
  forward: ['appMessagesManager', 'forwardMessages'],
  generateFakeAvatarMessage: ['appMessagesManager', 'generateFakeAvatarMessage'],
  generateMessageId: ['appMessagesIdsManager', 'generateMessageId'],
  getEphemeralHistory: ['appMessagesManager', 'getEphemeralHistory'],
  getExtendedMedia: ['appMessagesManager', 'getExtendedMedia'],
  getFactCheck: ['appMessagesManager', 'getFactCheck'],
  getFirstMessageToEdit: ['appMessagesManager', 'getFirstMessageToEdit'],
  getGroupedText: ['appMessagesManager', 'getGroupedText'],
  getGroupsFirstMessage: ['appMessagesManager', 'getGroupsFirstMessage'],
  getHistory: ['appMessagesManager', 'getHistory'],
  getInboxReadMaxId: ['appMessagesManager', 'getInboxReadMaxId'],
  getAuthor: ['appMessagesManager', 'getMessageAuthor', (peerId, messageId) => [peerId.toChatId(), messageId]],
  getMessageById: ['appMessagesManager', 'getMessageById'],
  getMessageByPeer: ['appMessagesManager', 'getMessageByPeer'],
  getMessageFromStorage: ['appMessagesManager', 'getMessageFromStorage'],
  getReactionsAndReadParticipants: ['appMessagesManager', 'getMessageReactionsListAndReadParticipants', ({message, limit, reaction, cursor, skipReadParticipants, skipReactions}) => [message, limit, reaction, cursor, skipReadParticipants, skipReactions]],
  getReadParticipants: ['appMessagesManager', 'getMessageReadParticipants'],
  getMessageWithCommentReplies: ['appMessagesManager', 'getMessageWithCommentReplies'],
  getMessageWithReplies: ['appMessagesManager', 'getMessageWithReplies'],
  getMessagesByGroupedId: ['appMessagesManager', 'getMessagesByGroupedId'],
  getMidsByGroupedId: ['appMessagesManager', 'getMidsByGroupedId'],
  getMidsByMessage: ['appMessagesManager', 'getMidsByMessage'],
  getOutboxReadDate: ['appMessagesManager', 'getOutboxReadDate'],
  getPinned: ['appMessagesManager', 'getPinnedMessage'],
  getPinnedCount: ['appMessagesManager', 'getPinnedMessagesCount'],
  getReadMaxIdIfUnread: ['appMessagesManager', 'getReadMaxIdIfUnread'],
  getRichPage: ['appMessagesManager', 'getRichMessage'],
  getScheduledMessageByPeer: ['appMessagesManager', 'getScheduledMessageByPeer'],
  getScheduledMessages: ['appMessagesManager', 'getScheduledMessages'],
  getScheduledMessagesStorage: ['appMessagesManager', 'getScheduledMessagesStorage'],
  getSearchCounters: ['appMessagesManager', 'getSearchCounters', ({peerId, filters, canCache, threadId}) => [peerId, filters, canCache, threadId]],
  getSearchCalendar: ['appMessagesManager', 'getSearchResultsCalendar', ({cursor, ...rest}) => [{...rest, offsetId: cursor}]],
  getSponsored: ['appMessagesManager', 'getSponsoredMessage'],
  getTranscriptionState: ['appMessagesManager', 'getTranscriptionState'],
  getUploadPromise: ['appMessagesManager', 'getUploadPromise'],
  getWebPagePreview: ['appWebPagesManager', 'getWebPagePreview'],
  hidePinnedBar: ['appMessagesManager', 'hidePinnedMessages'],
  recordViews: ['appMessagesManager', 'incrementMessageViews'],
  isMessageUnread: ['appMessagesManager', 'isMessageUnread'],
  markDialogUnread: ['appMessagesManager', 'markDialogUnread'],
  mutePeer: ['appMessagesManager', 'mutePeer'],
  rateTranscription: ['appMessagesManager', 'rateTranscribedAudio'],
  readAllHistory: ['appMessagesManager', 'readAllHistory'],
  readHistory: ['appMessagesManager', 'readHistory'],
  readMessages: ['appMessagesManager', 'readMessages'],
  reloadMessage: ['appMessagesManager', 'reloadMessage'],
  reloadMessages: ['appMessagesManager', 'reloadMessages'],
  report: ['appMessagesManager', 'reportMessages', ({peerId, messageIds, option, comment}) => [peerId, messageIds, option, comment]],
  reportMusicListen: ['appMessagesManager', 'reportMusicListen'],
  reportReadMetrics: ['appMessagesManager', 'reportReadMetrics'],
  reportSpam: ['appMessagesManager', 'reportSpam'],
  reportSpamMessages: ['appMessagesManager', 'reportSpamMessages', ({peerId, participantPeerId, messageIds}) => [peerId, participantPeerId, messageIds]],
  reportSponsored: ['appMessagesManager', 'reportSponsoredMessage'],
  requestHistory: ['appMessagesManager', 'requestHistory'],
  retryEphemeral: ['appMessagesManager', 'retryEphemeralMessage'],
  saveLogsMessage: ['appMessagesManager', 'saveLogsMessage'],
  saveMessages: ['appMessagesManager', 'saveMessages'],
  searchLocalMessages: ['appMessagesManager', 'searchLocalMessages'],
  sendContact: ['appMessagesManager', 'sendContact', ({payment, ...rest}) => [{...rest, confirmedPaymentResult: payment}]],
  sendFile: ['appMessagesManager', 'sendFile'],
  sendGrouped: ['appMessagesManager', 'sendGrouped'],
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
  toggleDialogPin: ['appMessagesManager', 'toggleDialogPin'],
  togglePeerMute: ['appMessagesManager', 'togglePeerMute'],
  transcribeAudio: ['appMessagesManager', 'transcribeAudio'],
  unpinAll: ['appMessagesManager', 'unpinAllMessages'],
  updateFactCheck: ['appMessagesManager', 'updateFactCheck', ({peerId, messageId, text}) => [peerId, messageId, text]],
  updateMessage: ['appMessagesManager', 'updateMessage'],
  updatePinnedMessage: ['appMessagesManager', 'updatePinnedMessage'],
  toggleChecklistItems: ['appMessagesManager', 'updateTodo'],
  viewSponsored: ['appMessagesManager', 'viewSponsoredMessage'],
  getTypings: ['appProfileManager', 'getPeerTypings']
});

export function createMessagesService(context) {
  const service = createManagerService(messagesBindings, context);
  return Object.assign(service, {
    async getWebPage(url) {
      try {
        return await invokeTelegramManager('appWebPagesManager', 'getWebPage', [url], context);
      } catch(error) {
        if(error.type !== 'WEBPAGE_NOT_FOUND') throw error;
        return undefined;
      }
    },
    peekGroupsFirstMessage: (message) =>
      requireTelegramProxy('messages.peekGroupsFirstMessage').getGroupsFirstMessage(message),
    peekMessageById: (messageId) =>
      requireTelegramProxy('messages.peekMessageById').getMessageById(messageId),
    peek: (peerId, messageId) =>
      requireTelegramProxy('messages.peek').getMessageByPeer(peerId, messageId),
    peekMessagesByGroupedId: (groupedId) =>
      requireTelegramProxy('messages.peekMessagesByGroupedId').getMessagesByGroupedId(groupedId),
    peekMidsByGroupedId: (groupedId, sort = 'asc') =>
      requireTelegramProxy('messages.peekMidsByGroupedId').getMidsByGroupedId(groupedId, sort)
  });
}
