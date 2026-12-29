/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import LazyLoadQueueBase from '@components/lazyLoadQueueBase';
import {LogTypes} from '@lib/logger';
import {getMiddleware} from '@helpers/middleware';
import debounce from '@helpers/schedulers/debounce';
import {AppManager} from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import ctx from '@environment/ctx';
import {isDialog} from '@appManagers/utils/dialogs/isDialog';
import PaidMessagesQueue from '@appManagers/utils/messages/paidMessagesQueue';
import {createSlowModeQueue} from '@appManagers/utils/messages/slowModeQueue';
import RepayRequestHandler from '@appManagers/utils/repayRequestHandler';
import {EPHEMERAL_MESSAGE_PRUNE_INTERVAL, Batcher} from '@appManagers/messages/shared';
import applyMixins from '@helpers/applyMixins';
import {MessagesUpdatesMixin} from '@appManagers/messages/updatesMessages';
import {MessagesStatusUpdatesMixin} from '@appManagers/messages/updatesStatus';
import {MessagesEphemeralMixin} from '@appManagers/messages/ephemeral';
import {MessagesEditingAndMediaMixin} from '@appManagers/messages/editingAndMedia';
import {MessagesSendTextAndOtherMixin} from '@appManagers/messages/sendTextAndOther';
import {MessagesSendFilesAndAlbumsMixin} from '@appManagers/messages/sendFilesAndAlbums';
import {MessagesSendPipelineMixin} from '@appManagers/messages/sendPipeline';
import {MessagesForwardingAndSlowModeMixin} from '@appManagers/messages/forwardingAndSlowMode';
import {MessagesStorageAndSavingMixin} from '@appManagers/messages/storageAndSaving';
import {MessagesHistoryMixin} from '@appManagers/messages/history';
import {MessagesDialogsMixin} from '@appManagers/messages/dialogs';
import {MessagesDeletionsAndFlushMixin} from '@appManagers/messages/deletionsAndFlush';
import {MessagesReadAndMentionsMixin} from '@appManagers/messages/readAndMentions';
import {MessagesSearchAndFetchingMixin} from '@appManagers/messages/searchAndFetching';
import {MessagesThreadsAndTopicsMixin} from '@appManagers/messages/threadsAndTopics';
import {MessagesFeaturesAndActionsMixin} from '@appManagers/messages/featuresAndActions';

export {SUGGESTED_POST_MIN_THRESHOLD_SECONDS, HistoryType} from '@appManagers/messages/shared';

export class AppMessagesManager extends AppManager {
  constructor() {
    super();
    this.pendingByRandomId = {};
    this.pendingByMessageId = {};
    this.pendingAfterMsgs = {};
    this.pendingTopMsgs = {};
    this.fillConversationsPromises = {};
    this.tempFinalizeCallbacks = {};
    this.pendingNewBotforumTopics = {};
    this.sendSmthLazyLoadQueue = new LazyLoadQueueBase(10);
    this.conversationPreviewLoadQueue = new LazyLoadQueueBase(4);
    this.conversationPreviewPromises = new Map();
    this.messageAuthors = new Map();
    this.needSingleMessages = new Map();
    this.extendedMedia = new Map();
    this.richMessages = new Map();
    this.deletedMessages = new Set();
    this.maxSeenId = 0;
    this.migratedFromTo = {};
    this.migratedToFrom = {};
    this.newDialogsToHandle = new Map();
    this.newUpdatesAfterReloadToHandle = {};
    this.notificationsToHandle = {};
    this.reloadConversationsPeers = new Map();
    this.groupedTempId = 0;
    this.mediaTempId = 0;
    this.mediaTempMap = {};
    this.typings = {};
    this.unreadMentions = {};
    this.goToNextMentionPromises = {};
    this.batchUpdates = {};
    this.tempMids = {};
    this.historyMaxIdSubscribed = new Map();
    this.paidMessagesQueue = new PaidMessagesQueue;
    this.slowModeMessagesByKey = new Map();
    this.slowModeKeyByRandomId = new Map();
    this.slowModeQueue = createSlowModeQueue({
        onQueueUpdate: ({peerId, key, sendAtMs, position}) => {
            this.handleSlowModeQueueUpdate(peerId, key, sendAtMs, position);
        }
    });
    this.typingBotforumMessages = new Map();
    this.pendingEditingMessages = new Map();
    this.transcriptionIds = new Map();
    this.ratedTranscriptions = new Set();
    this.pendingTranscriptionRatings = new Map();
    this.readMetricsPending = new Map();
    this.name = 'MESSAGES';
    this.logTypes = LogTypes.Error | LogTypes.Debug | LogTypes.Log | LogTypes.Warn;
    this.clear = this.clear.bind(this);
    this.pruneEphemeralMessages = this.pruneEphemeralMessages.bind(this);
    this.onUpdateNewEphemeralMessage = this.onUpdateNewEphemeralMessage.bind(this);
    this.onUpdateEditEphemeralMessage = this.onUpdateEditEphemeralMessage.bind(this);
    this.onUpdateDeleteEphemeralMessages = this.onUpdateDeleteEphemeralMessages.bind(this);
    this.handleNewDialogs = this.handleNewDialogs.bind(this);
    this.handleNotifications = this.handleNotifications.bind(this);
    this.onUpdateMessageId = this.onUpdateMessageId.bind(this);
    this.onUpdateNewMessage = this.onUpdateNewMessage.bind(this);
    this.onUpdateMessageReactions = this.onUpdateMessageReactions.bind(this);
    this.onUpdateDialogUnreadMark = this.onUpdateDialogUnreadMark.bind(this);
    this.onUpdateEditMessage = this.onUpdateEditMessage.bind(this);
    this.onUpdateReadHistory = this.onUpdateReadHistory.bind(this);
    this.onUpdateReadMessagesContents = this.onUpdateReadMessagesContents.bind(this);
    this.onUpdateChannelAvailableMessages = this.onUpdateChannelAvailableMessages.bind(this);
    this.onUpdateDeleteMessages = this.onUpdateDeleteMessages.bind(this);
    this.onUpdateChannel = this.onUpdateChannel.bind(this);
    this.onUpdateChannelReload = this.onUpdateChannelReload.bind(this);
    this.onUpdateChannelMessageViews = this.onUpdateChannelMessageViews.bind(this);
    this.onUpdateServiceNotification = this.onUpdateServiceNotification.bind(this);
    this.onUpdatePinnedMessages = this.onUpdatePinnedMessages.bind(this);
    this.onUpdateNotifySettings = this.onUpdateNotifySettings.bind(this);
    this.onUpdateNewScheduledMessage = this.onUpdateNewScheduledMessage.bind(this);
    this.onUpdateDeleteScheduledMessages = this.onUpdateDeleteScheduledMessages.bind(this);
    this.onUpdateMessageExtendedMedia = this.onUpdateMessageExtendedMedia.bind(this);
    this.onUpdateTranscribedAudio = this.onUpdateTranscribedAudio.bind(this);
    this.batchUpdateViews = this.batchUpdateViews.bind(this);
    this.batchUpdateReactions = this.batchUpdateReactions.bind(this);
    this.flushReadMetrics = this.flushReadMetrics.bind(this);
    this.processFactCheckBatch = this.processFactCheckBatch.bind(this);
    this.processChecklistBatch = this.processChecklistBatch.bind(this);
  }

  clear(init) {
      if(this.middleware) {
          this.middleware.clean();
          this.waitingTranscriptions.forEach((promise) => promise.reject());
      }
      else {
          this.middleware = getMiddleware();
          this.uploadFilePromises = {};
      }
      this.fillConversationsPromises = {};
      this.messagesStorageByPeerId = {};
      this.groupedMessagesStorage = {};
      this.scheduledMessagesStorage = {};
      this.logsMessagesStorage = {};
      this.historiesStorage = {};
      this.threadsStorage = {};
      this.searchesStorage = {};
      this.pinnedMessages = {};
      this.threadsServiceMessagesIdsStorage = {};
      this.threadsToReplies = {};
      this.references = {};
      this.waitingTranscriptions = new Map();
      this.transcriptionIds.clear();
      this.ratedTranscriptions.clear();
      this.pendingTranscriptionRatings.clear();
      this.pendingNewBotforumTopics = {};
      this.pendingEditingMessages = new Map();
      this.messageAuthors.clear();
      this.ephemeralMidsByPeerId = new Map();
      this.ephemeralOrderByPeerId = new Map();
      this.ephemeralOrder = 0;
      this.pendingEphemeralMessages = new Map();
      this.ephemeralCallbackTopicHints = new Map();
      this.pendingEphemeralRetries = new Map();
      this.ephemeralRetryId = 0;
      this.slowModeQueue && this.slowModeQueue.clear();
      this.slowModeMessagesByKey.clear();
      this.slowModeKeyByRandomId.clear();
      if(this.pendingEphemeralMessagesTimeout) {
          ctx.clearTimeout(this.pendingEphemeralMessagesTimeout);
          this.pendingEphemeralMessagesTimeout = undefined;
      }
      if(!init) {
          this.appProfileManager.clearBotCommands();
      }
      this.dialogsStorage && this.dialogsStorage.clear(init);
      this.filtersStorage && this.filtersStorage.clear(init);
  }

  after() {
      this.clear(true);
      this.repayRequestHandler = new RepayRequestHandler({
          rootScope: this.rootScope
      });
      this.apiUpdatesManager.addMultipleEventsListeners({
          updateMessageID: this.onUpdateMessageId,
          updateNewDiscussionMessage: this.onUpdateNewMessage,
          updateNewMessage: this.onUpdateNewMessage,
          updateNewChannelMessage: this.onUpdateNewMessage,
          updateDialogUnreadMark: this.onUpdateDialogUnreadMark,
          updateEditMessage: this.onUpdateEditMessage,
          updateEditChannelMessage: this.onUpdateEditMessage,
          updateMessageReactions: this.onUpdateMessageReactions,
          updateReadChannelDiscussionInbox: this.onUpdateReadHistory,
          updateReadChannelDiscussionOutbox: this.onUpdateReadHistory,
          updateReadHistoryInbox: this.onUpdateReadHistory,
          updateReadHistoryOutbox: this.onUpdateReadHistory,
          updateReadChannelInbox: this.onUpdateReadHistory,
          updateReadChannelOutbox: this.onUpdateReadHistory,
          updateReadMonoForumInbox: this.onUpdateReadHistory,
          updateReadMonoForumOutbox: this.onUpdateReadHistory,
          updateChannelReadMessagesContents: this.onUpdateReadMessagesContents,
          updateReadMessagesContents: this.onUpdateReadMessagesContents,
          updateChannelAvailableMessages: this.onUpdateChannelAvailableMessages,
          updateDeleteMessages: this.onUpdateDeleteMessages,
          updateDeleteChannelMessages: this.onUpdateDeleteMessages,
          updateNewEphemeralMessage: this.onUpdateNewEphemeralMessage,
          updateEditEphemeralMessage: this.onUpdateEditEphemeralMessage,
          updateDeleteEphemeralMessages: this.onUpdateDeleteEphemeralMessages,
          updateChannel: this.onUpdateChannel,
          updateChannelReload: this.onUpdateChannelReload,
          updateChannelMessageViews: this.onUpdateChannelMessageViews,
          updateServiceNotification: this.onUpdateServiceNotification,
          updatePinnedMessages: this.onUpdatePinnedMessages,
          updatePinnedChannelMessages: this.onUpdatePinnedMessages,
          updateNotifySettings: this.onUpdateNotifySettings,
          updateNewScheduledMessage: this.onUpdateNewScheduledMessage,
          updateDeleteScheduledMessages: this.onUpdateDeleteScheduledMessages,
          updateMessageExtendedMedia: this.onUpdateMessageExtendedMedia,
          updateTranscribedAudio: this.onUpdateTranscribedAudio
      });
      ctx.setInterval(this.pruneEphemeralMessages, EPHEMERAL_MESSAGE_PRUNE_INTERVAL);
      // ! Invalidate notify settings, can optimize though
      this.rootScope.addEventListener('notify_peer_type_settings', ({key, settings} = {}) => {
          if(!key) {
              return;
          }
          const dialogs = this.dialogsStorage.getFolderDialogs(0).concat(this.dialogsStorage.getFolderDialogs(1));
          let filterFunc;
          if(key === 'notifyUsers')
              filterFunc = (dialog) => dialog.peerId.isUser();
          else if(key === 'notifyBroadcasts')
              filterFunc = (dialog) => this.appPeersManager.isBroadcast(dialog.peerId);
          else
              filterFunc = (dialog) => this.appPeersManager.isAnyGroup(dialog.peerId);
          dialogs
              .filter(filterFunc)
              .forEach((dialog) => {
              this.rootScope.dispatchEvent('dialog_notify_settings', dialog);
          });
      });
      this.rootScope.addEventListener('webpage_updated', ({id, msgs}) => {
          msgs.forEach(({peerId, mid, isScheduled}) => {
              const storage = isScheduled ? this.getScheduledMessagesStorage(peerId) : this.getHistoryMessagesStorage(peerId);
              const message = this.getMessageFromStorage(storage, mid);
              if(!message) {
                  return;
              }
              this.modifyMessage(message, (message) => {
                  message.media = Object.assign(Object.assign({_: 'messageMediaWebPage', pFlags: {}}, (message.media || {})), {webpage: this.appWebPagesManager.getCachedWebPage(id)});
              }, storage);
              this.dispatchMessageEditEvent(message, storage.key);
          });
      });
      this.rootScope.addEventListener('draft_updated', ({peerId, threadId, monoforumThreadId, draft}) => {
          if(monoforumThreadId) {
              const dialog = this.monoforumDialogsStorage.getDialogByParent(peerId, monoforumThreadId);
              if(!dialog)
                  return;
              dialog.draft = draft;
              this.monoforumDialogsStorage.updateDialogIndex(dialog);
              this.rootScope.dispatchEvent('monoforum_draft_update', {dialog});
              return;
          }
          const dialog = this.dialogsStorage.getAnyDialog(peerId, threadId);
          if(dialog) {
              dialog.draft = draft;
              let drop = false;
              if(!draft && !getServerMessageId(dialog.top_message)) {
                  this.dialogsStorage.dropDialog(peerId);
                  drop = true;
              }
              else {
                  this.dialogsStorage.generateIndexForDialog(dialog);
                  this.dialogsStorage.pushDialog({dialog});
              }
              this.dialogsStorage.flushMirroredDialogs?.();
              this.rootScope.dispatchEvent('dialog_draft', {
                  peerId,
                  dialog,
                  drop,
                  draft
              });
          }
          else if(threadId) {
              const chat = this.appChatsManager.getChat(peerId.toChatId());
              if(!chat) {
                  this.reloadConversation(peerId);
              }
              else if(chat.pFlags.forum) {
                  this.dialogsStorage.getForumTopicById(peerId, threadId);
              }
          }
          else {
              this.reloadConversation(peerId);
          }
      });
      this.rootScope.addEventListener('poll_update', ({poll}) => {
          const set = this.appPollsManager.pollToMessages[poll.id];
          if(!set) {
              return;
          }
          for(const key of set) {
              const {message, isScheduled} = this.appPollsManager.getPollMessageByKey(key);
              if(message) {
                  this.onMessageModification(message, isScheduled ? this.getScheduledMessagesStorage(message.peerId) : undefined);
                  if(!isScheduled)
                      this.setDialogToStateIfMessageIsTop(message);
              }
          }
      });
      // * clear forum cache
      this.rootScope.addEventListener('chat_toggle_forum', ({chatId, enabled}) => {
          const peerId = chatId.toPeerId(true);
          if(!enabled) {
              delete this.threadsStorage[peerId];
              for(const key in this.pinnedMessages) {
                  if(+key === peerId && key.startsWith(peerId + '_')) {
                      delete this.pinnedMessages[key];
                  }
              }
          }
      });
      this.rootScope.addEventListener('dialog_drop', (dialog) => {
          if(isDialog(dialog)) {
              this.flushStoragesByPeerId(dialog.peerId);
          }
      });
      this.batchUpdatesDebounced = debounce(() => {
          for(const event in this.batchUpdates) {
              const details = this.batchUpdates[event];
              delete this.batchUpdates[event];
              // @ts-ignore
              const result = details.callback(details.batch);
              if(result && (!(result instanceof Array) || result.length)) {
                  this.rootScope.dispatchEvent(event, result);
              }
          }
      }, 33, false, true);
      this.factCheckBatcher = new Batcher({
          processBatch: this.processFactCheckBatch
      });
      this.checklistBatcher = new Batcher({
          delay: 500,
          debounce: true,
          processBatch: this.processChecklistBatch
      });
      return this.appStateManager.getState().then((state) => {
          if(state.maxSeenMsgId) {
              this.maxSeenId = state.maxSeenMsgId;
          }
      });
  }
}

applyMixins(AppMessagesManager, [
  MessagesUpdatesMixin,
  MessagesStatusUpdatesMixin,
  MessagesEphemeralMixin,
  MessagesEditingAndMediaMixin,
  MessagesSendTextAndOtherMixin,
  MessagesSendFilesAndAlbumsMixin,
  MessagesSendPipelineMixin,
  MessagesForwardingAndSlowModeMixin,
  MessagesStorageAndSavingMixin,
  MessagesHistoryMixin,
  MessagesDialogsMixin,
  MessagesDeletionsAndFlushMixin,
  MessagesReadAndMentionsMixin,
  MessagesSearchAndFetchingMixin,
  MessagesThreadsAndTopicsMixin,
  MessagesFeaturesAndActionsMixin
]);
