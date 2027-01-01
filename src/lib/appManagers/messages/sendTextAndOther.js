import {randomLong} from '@helpers/random';
import copy from '@helpers/object/copy';
import splitStringByLength from '@helpers/string/splitStringByLength';
import sliceMessageEntities from '@helpers/sliceMessageEntities';
import {parseMarkdown} from '@/backends/telegram/richText';
import defineNotNumerableProperties from '@helpers/object/defineNotNumerableProperties';
import noop from '@helpers/noop';
import {makeMessageMediaInputForSuggestedPost} from '@appManagers/utils/messages/makeMessageMediaInput';
import resolveInputPeerFields from '@appManagers/utils/peers/resolveInputPeerFields';
import pickKeys from '@helpers/object/pickKeys';
import namedPromises from '@helpers/namedPromises';
import {
  createPendingAfterRequestOptions,
  getGeoPoint,
  getInputGeoPoint,
  resolveSendEphemeralContext,
  trackPendingAfterMessage,
  sendRefusal
} from '@appManagers/messages/shared';
import {
  getOfflineSafeAppConfig,
  getOfflineSafeConfig,
  sanitizeOutboxValue
} from '@/ugram/storage/offlineOutbox';

const SERIALIZABLE_SEND_OPTIONS = [
  'peerId',
  'threadId',
  'replyTo',
  'replyToMsgId',
  'replyToPeerId',
  'replyToStoryId',
  'replyToMonoforumPeerId',
  'replyToQuote',
  'scheduleDate',
  'scheduleRepeatPeriod',
  'silent',
  'sendAsPeerId',
  'clearDraft',
  'noWebPage',
  'webPage',
  'webPageOptions',
  'invertMedia',
  'effect',
  'updateStickersetOrder',
  'viaBotId',
  'queryId',
  'resultId',
  'suggestedPost',
  'confirmedPaymentResult'
];

export class MessagesSendTextAndOtherMixin {
  getCommonThingsForSending() {
      return namedPromises({
          config: getOfflineSafeConfig(this.apiManager, this.appStateManager),
          appConfig: getOfflineSafeAppConfig(this.apiManager, this.appStateManager)
      });
  }

  processSentTextUpdates({message, updates, options, isChannel, paidStars}) {
      var _a;
      if(!updates) {
          return;
      }
      if(updates._ === 'updateShortSentMessage') {
          const promise = message.promise;
          delete message.promise;
          const newMessage = copy(message);
          defineNotNumerableProperties(message, ['promise']);
          message.promise = promise;
          newMessage.date = updates.date;
          newMessage.id = updates.id;
          newMessage.media = updates.media;
          newMessage.entities = updates.entities;
          newMessage.ttl_period = updates.ttl_period;
          this.wrapMessageEntities(newMessage);
          if(updates.pFlags.out) {
              newMessage.pFlags.out = true;
          }
          const {pts, pts_count} = updates;
          this.apiUpdatesManager.processLocalUpdate({
              _: 'updateMessageID',
              random_id: message.random_id,
              id: newMessage.id
          });
          this.apiUpdatesManager.processLocalUpdate({
              _: options.scheduleDate ? 'updateNewScheduledMessage' : (isChannel ? 'updateNewChannelMessage' : 'updateNewMessage'),
              message: newMessage,
              pts,
              pts_count
          });
          return;
      }
      if(updates.updates) {
          updates.updates.forEach((update) => {
              if(update._ === 'updateDraftMessage') {
                  update.local = true;
              }
          });
      }
      this.apiUpdatesManager.processUpdateMessage(updates);
      this.apiUpdatesManager.processPaidMessageUpdate({
          paidStars,
          wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
      });
  }

  invokeSendTextApi({peerId, text, randomId, sendEntities, options, webPageSend, paidStars, suggestedPost}) {
      var _a;
      const sentRequestOptions = createPendingAfterRequestOptions(this.pendingAfterMsgs, peerId);
      const sendAs = options.sendAsPeerId ? this.appPeersManager.getInputPeerById(options.sendAsPeerId) : undefined;
      const inputPeer = this.appPeersManager.getInputPeerById(peerId);
      const replyTo = options.replyTo;
      let apiPromise;
      if(options.viaBotId) {
          apiPromise = this.apiManager.invokeApiAfter('messages.sendInlineBotResult', {
              peer: inputPeer,
              random_id: randomId,
              reply_to: replyTo,
              query_id: options.queryId,
              id: options.resultId,
              clear_draft: options.clearDraft,
              send_as: sendAs,
              allow_paid_stars: paidStars
          }, sentRequestOptions);
      }
      else {
          let media;
          if((_a = options.suggestedPost) === null || _a === void 0 ? void 0 : _a.changeMid) {
              const changingMessage = this.getMessageByPeer(peerId, options.suggestedPost.changeMid);
              if((changingMessage === null || changingMessage === void 0 ? void 0 : changingMessage._) === 'message')
                  media = makeMessageMediaInputForSuggestedPost(changingMessage.media);
          }
          const commonOptions = {
              peer: inputPeer,
              message: text,
              random_id: randomId,
              reply_to: replyTo,
              entities: sendEntities,
              clear_draft: options.clearDraft,
              schedule_date: options.scheduleDate || undefined,
              schedule_repeat_period: options.scheduleRepeatPeriod || undefined,
              silent: options.silent,
              send_as: sendAs,
              update_stickersets_order: options.updateStickersetOrder,
              invert_media: options.invertMedia,
              effect: options.effect,
              allow_paid_stars: paidStars,
              suggested_post: suggestedPost,
              media
          };
          const mergedOptions = Object.assign(Object.assign({}, commonOptions), webPageSend);
          apiPromise = this.apiManager.invokeApiAfter(options.webPage || media ? 'messages.sendMedia' : 'messages.sendMessage', mergedOptions, sentRequestOptions);
      }
      return trackPendingAfterMessage(this.pendingAfterMsgs, peerId, sentRequestOptions, apiPromise);
  }

  async replayOfflineSendText(item) {
      var _a;
      const {peerId, text, sendEntities, randomId, tempMid, options = {}, webPageSend = {}, messageSnapshot} = item.payload;
      const isChannel = this.appPeersManager.isChannel(peerId);
      const storage = options.scheduleDate ? this.getScheduledMessagesStorage(peerId) : this.getHistoryMessagesStorage(peerId);
      const message = this.getMessageFromStorage(storage, tempMid) || Object.assign({}, messageSnapshot, {
          id: tempMid,
          mid: tempMid,
          peerId,
          random_id: randomId
      });
      const paidStars = ((_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.starsAmount) || undefined;
      const updates = await this.enqueueSlowModeSend({
          peerId,
          messages: [message],
          scheduleDate: options.scheduleDate,
          execute: () => this.invokeSendTextApi({
              peerId,
              text,
              randomId,
              sendEntities,
              options,
              webPageSend,
              paidStars,
              suggestedPost: message.suggested_post
          })
      });
      this.processSentTextUpdates({message, updates, options, isChannel, paidStars});
  }

  async replayOfflineSendOther(item) {
      var _a;
      const {peerId, inputMedia, randomId, tempMid, messageText = '', options = {}, messageSnapshot} = item.payload;
      const storage = options.scheduleDate ? this.getScheduledMessagesStorage(peerId) : this.getHistoryMessagesStorage(peerId);
      const message = this.getMessageFromStorage(storage, tempMid) || Object.assign({}, messageSnapshot, {
          id: tempMid,
          mid: tempMid,
          peerId,
          random_id: randomId
      });
      const paidStars = ((_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.starsAmount) || undefined;
      const sendNow = () => {
          const sentRequestOptions = createPendingAfterRequestOptions(this.pendingAfterMsgs, peerId);
          const sendAs = options.sendAsPeerId ? this.appPeersManager.getInputPeerById(options.sendAsPeerId) : undefined;
          const apiPromise = options.viaBotId ?
              this.apiManager.invokeApiAfter('messages.sendInlineBotResult', {
                  peer: this.appPeersManager.getInputPeerById(peerId),
                  random_id: randomId,
                  reply_to: options.replyTo,
                  query_id: options.queryId,
                  id: options.resultId,
                  clear_draft: options.clearDraft,
                  schedule_date: options.scheduleDate,
                  silent: options.silent,
                  send_as: sendAs,
                  allow_paid_stars: paidStars
              }, sentRequestOptions) :
              this.apiManager.invokeApiAfter('messages.sendMedia', {
                  peer: this.appPeersManager.getInputPeerById(peerId),
                  media: inputMedia,
                  random_id: randomId,
                  reply_to: options.replyTo,
                  message: messageText,
                  entities: undefined,
                  clear_draft: options.clearDraft,
                  schedule_date: options.scheduleDate,
                  schedule_repeat_period: options.scheduleRepeatPeriod || undefined,
                  silent: options.silent,
                  send_as: sendAs,
                  update_stickersets_order: options.updateStickersetOrder,
                  allow_paid_stars: paidStars
              }, sentRequestOptions);
          return trackPendingAfterMessage(this.pendingAfterMsgs, peerId, sentRequestOptions, apiPromise);
      };
      const updates = await this.enqueueSlowModeSend({
          peerId,
          messages: [message],
          scheduleDate: options.scheduleDate,
          execute: sendNow
      });
      if(!updates) {
          return;
      }
      if(updates.updates) {
          updates.updates.forEach((update) => {
              if(update._ === 'updateDraftMessage') {
                  update.local = true;
              }
          });
      }
      this.apiUpdatesManager.processUpdateMessage(updates);
      this.apiUpdatesManager.processPaidMessageUpdate({
          paidStars,
          wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
      });
  }

  async sendText(options) {
      var _a, _b, _c, _d, _e, _f;
      let {peerId, text} = options;
      if(!text.trim() && !((_a = options.suggestedPost) === null || _a === void 0 ? void 0 : _a.changeMid)) {
          return;
      }
      peerId = this.appPeersManager.getPeerMigratedTo(peerId) || peerId;
      options.peerId = peerId;
      const ephemeralContext = resolveSendEphemeralContext(this, peerId, options, text);
      (_b = options.entities) !== null && _b !== void 0 ? _b : (options.entities = []);
      (_c = options.webPageOptions) !== null && _c !== void 0 ? _c : (options.webPageOptions = {});
      const {config, appConfig} = await this.checkSendOptions(options);
      if(ephemeralContext) {
          if(!('receiverId' in ephemeralContext) || options.scheduleDate) {
              return;
          }
          const {receiverId, replyTo: ephemeralReplyTo} = ephemeralContext;
          let entities = options.entities;
          if(!options.viaBotId) {
              [text, entities] = parseMarkdown(text, entities);
          }
          if(options.clearDraft) {
              this.appDraftsManager.clearDraft({
                  peerId,
                  threadId: options.threadId
              });
          }
          return this.sendEphemeralMessage({
              peerId,
              receiverId,
              message: text,
              entities: this.getInputEntities(entities),
              media: this.getInputMediaWebPage(options),
              query_id: options.queryId,
              reply_markup: options.replyMarkup,
              reply_to: ephemeralReplyTo || options.replyTo
          }).then(noop);
      }
      if((_d = appConfig.emojies_send_dice) === null || _d === void 0 ? void 0 : _d.includes(text.trim())) {
          return this.sendOther(Object.assign(Object.assign({}, options), {inputMedia: {
                  _: 'inputMediaDice',
                  emoticon: text.trim()
              }}));
      }
      const MAX_LENGTH = config.message_length_max;
      const splitted = splitStringByLength(text, MAX_LENGTH);
      text = splitted[0];
      if(splitted.length > 1) {
          if(((_e = options.webPage) === null || _e === void 0 ? void 0 : _e._) === 'webPage' && !text.includes(options.webPage.url)) {
              delete options.webPage;
          }
      }
      const originalEntities = options.entities;
      let entities = splitted.length > 1 && (originalEntities === null || originalEntities === void 0 ? void 0 : originalEntities.length) ?
          sliceMessageEntities(originalEntities, 0, text.length) :
          originalEntities;
      if(!options.viaBotId) {
          [text, entities] = parseMarkdown(text, entities);
      }
      const sendEntities = this.getInputEntities(entities);
      const message = this.generateOutgoingMessage(peerId, options);
      message.entities = entities;
      message.message = text;
      const isChannel = this.appPeersManager.isChannel(peerId);
      const webPageSend = this.generateOutgoingWebPage(message, options);
      const toggleError = (error, repayRequest) => {
          this.onMessagesSendError([message], error, repayRequest);
          this.rootScope.dispatchEvent('messages_pending');
      };
      const paidStars = ((_f = options.confirmedPaymentResult) === null || _f === void 0 ? void 0 : _f.starsAmount) || undefined;
      if(this.isOffline()) {
          message.send = () => {
              message.promise.resolve();
              return Promise.resolve();
          };
          this.beforeMessageSending(message, {
              isScheduled: !!options.scheduleDate || undefined,
              threadId: options.threadId,
              clearDraft: options.clearDraft,
              sequential: true,
              confirmedPaymentResult: options.confirmedPaymentResult
          });
          const outboxItem = await this.getOfflineOutbox().enqueue({
              kind: 'send_text',
              peerId,
              threadId: options.threadId,
              randomId: message.random_id,
              tempMid: message.id,
              payload: {
                  peerId,
                  text,
                  entities,
                  sendEntities,
                  randomId: message.random_id,
                  tempMid: message.id,
                  isScheduled: !!options.scheduleDate,
                  options: pickKeys(options, SERIALIZABLE_SEND_OPTIONS),
                  webPageSend,
                  messageSnapshot: sanitizeOutboxValue(message)
              }
          });
          message.offlineOutboxId = outboxItem.id;
          await message.promise;
          let partOffset = splitted[0].length;
          for(let i = 1; i < splitted.length; ++i) {
              await this.sendText(Object.assign(Object.assign({}, options), {peerId, text: splitted[i], entities: (originalEntities === null || originalEntities === void 0 ? void 0 : originalEntities.length) ? sliceMessageEntities(originalEntities, partOffset, splitted[i].length) : undefined}));
              partOffset += splitted[i].length;
          }
          return;
      }
      message.send = () => {
          toggleError();
          const sendNow = () => this.invokeSendTextApi({
              peerId,
              text,
              randomId: message.random_id,
              sendEntities,
              options,
              webPageSend,
              paidStars,
              suggestedPost: message.suggested_post
          });
          return this.enqueueSlowModeSend({
              peerId,
              messages: [message],
              scheduleDate: options.scheduleDate,
              execute: sendNow
          }).then((updates) => {
              this.processSentTextUpdates({message, updates, options, isChannel, paidStars});
              message.promise.resolve();
          }, (error) => {
              var _a;
              const repayRequest = this.repayRequestHandler.tryRegisterRequest({
                  error,
                  messageCount: 1,
                  repayCallback: (override) => {
                      this.cancelPendingMessage(message.random_id);
                      this.sendText(Object.assign(Object.assign({}, options), override));
                  },
                  paidStars,
                  wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
              });
              toggleError(error, repayRequest);
              message.promise.resolve(sendRefusal(error));
          });
      };
      this.beforeMessageSending(message, {
          isScheduled: !!options.scheduleDate || undefined,
          threadId: options.threadId,
          clearDraft: options.clearDraft,
          sequential: true,
          confirmedPaymentResult: options.confirmedPaymentResult
      });
      const promises = [message.promise];
      let partOffset = splitted[0].length;
      for(let i = 1; i < splitted.length; ++i) {
          promises.push(this.sendText(Object.assign(Object.assign({}, options), {peerId, text: splitted[i], entities: (originalEntities === null || originalEntities === void 0 ? void 0 : originalEntities.length) ? sliceMessageEntities(originalEntities, partOffset, splitted[i].length) : undefined})));
          partOffset += splitted[i].length;
      }
      return Promise.all(promises).then((refusals) => refusals.find(Boolean));
  }

  sendLocation({peerId, latitude, longitude, accuracyRadius, ...options}) {
      const coordinates = {latitude, longitude, accuracyRadius};
      return this.sendOther(Object.assign(Object.assign({}, options), {
          peerId,
          inputMedia: {
              _: 'inputMediaGeoPoint',
              geo_point: getInputGeoPoint(coordinates)
          },
          geoPoint: getGeoPoint(coordinates)
      }));
  }

  sendVenue({peerId, latitude, longitude, accuracyRadius, title, address, provider = '', venueId = '', venueType = '', ...options}) {
      const coordinates = {latitude, longitude, accuracyRadius};
      return this.sendOther(Object.assign(Object.assign({}, options), {
          peerId,
          inputMedia: {
              _: 'inputMediaVenue',
              geo_point: getInputGeoPoint(coordinates),
              title,
              address,
              provider,
              venue_id: venueId,
              venue_type: venueType
          },
          geoPoint: getGeoPoint(coordinates)
      }));
  }

  sendLiveLocation({peerId, latitude, longitude, accuracyRadius, period = 900, heading, proximityNotificationRadius, stopped = false, ...options}) {
      const coordinates = {latitude, longitude, accuracyRadius};
      const pFlags = {};
      if(stopped) {
          pFlags.stopped = true;
      }
      if(heading !== undefined) {
          pFlags.heading = true;
      }
      if(period !== undefined) {
          pFlags.period = true;
      }
      if(proximityNotificationRadius !== undefined) {
          pFlags.proximity_notification_radius = true;
      }
      return this.sendOther(Object.assign(Object.assign({}, options), {
          peerId,
          inputMedia: {
              _: 'inputMediaGeoLive',
              pFlags,
              stopped: stopped || undefined,
              geo_point: getInputGeoPoint(coordinates),
              heading,
              period,
              proximity_notification_radius: proximityNotificationRadius
          },
          geoPoint: getGeoPoint(coordinates)
      }));
  }

  updateLiveLocation({message, latitude, longitude, accuracyRadius, period, heading, proximityNotificationRadius, stopped = false}) {
      const currentGeo = message.media && message.media._ === 'messageMediaGeoLive' ? message.media.geo : undefined;
      const coordinates = {
          latitude: latitude !== undefined ? latitude : currentGeo.lat,
          longitude: longitude !== undefined ? longitude : currentGeo.long,
          accuracyRadius: accuracyRadius !== undefined ? accuracyRadius : currentGeo.accuracy_radius
      };
      const currentPeriod = period !== undefined ? period : message.media.period;
      const pFlags = {};
      if(stopped) {
          pFlags.stopped = true;
      }
      if(heading !== undefined) {
          pFlags.heading = true;
      }
      if(currentPeriod !== undefined) {
          pFlags.period = true;
      }
      if(proximityNotificationRadius !== undefined) {
          pFlags.proximity_notification_radius = true;
      }
      return this.editMessage(message, message.message || '', {
          newMedia: {
              _: 'inputMediaGeoLive',
              pFlags,
              stopped: stopped || undefined,
              geo_point: getInputGeoPoint(coordinates),
              heading,
              period: currentPeriod,
              proximity_notification_radius: proximityNotificationRadius
          }
      });
  }

  stopLiveLocation(message) {
      return this.updateLiveLocation({message, stopped: true});
  }

  getRecentLocations({peerId, limit = 50, hash = '0'}) {
      return this.apiManager.invokeApiSingleProcess({
          method: 'messages.getRecentLocations',
          params: {
              peer: this.appPeersManager.getInputPeerById(peerId),
              limit,
              hash
          },
          processResult: (result) => {
              this.saveApiResult(result);
              return result;
          }
      });
  }

  sendContact({peerId, contactPeerId, monoforumThreadId, confirmedPaymentResult}) {
      return this.sendOther({
          peerId,
          inputMedia: this.appUsersManager.getContactMediaInput(contactPeerId),
          replyToMonoforumPeerId: monoforumThreadId,
          confirmedPaymentResult
      });
  }

  async sendOther(options) {
      var _a;
      let {peerId, inputMedia} = options;
      if(inputMedia?._ === 'inputMediaStory') {
          inputMedia = options.inputMedia = resolveInputPeerFields(this.appPeersManager, inputMedia);
      }
      peerId = this.appPeersManager.getPeerMigratedTo(peerId) || peerId;
      options.peerId = peerId;
      const noOutgoingMessage = /* inputMedia?._ === 'inputMediaPhotoExternal' ||  */ (inputMedia === null || inputMedia === void 0 ? void 0 : inputMedia._) === 'inputMediaDocumentExternal';
      const ephemeralContext = resolveSendEphemeralContext(this, peerId, options, '');
      if((inputMedia === null || inputMedia === void 0 ? void 0 : inputMedia._) === 'inputMediaTodo') {
          this.stripEphemeralReply(options);
      }
      await this.checkSendOptions(options);
      if(ephemeralContext) {
          if(!('receiverId' in ephemeralContext) ||
              options.scheduleDate ||
              inputMedia._ === 'messageMediaPending' ||
              inputMedia._ === 'inputMediaTodo' ||
              inputMedia._ === 'inputMediaPoll') {
              return;
          }
          const {receiverId, replyTo: ephemeralReplyTo} = ephemeralContext;
          if(options.clearDraft) {
              this.appDraftsManager.clearDraft({
                  peerId,
                  threadId: options.threadId
              });
          }
          return this.sendEphemeralMessage({
              peerId,
              receiverId,
              message: '',
              media: inputMedia,
              query_id: options.queryId,
              reply_markup: options.replyMarkup,
              reply_to: ephemeralReplyTo || options.replyTo
          }).then(noop);
      }
      const message = this.generateOutgoingMessage(peerId, options);
      let media;
      switch(inputMedia._) {
          case 'inputMediaPoll': {
              // const pollId = '' + message.id;
              const pollId = randomLong();
              inputMedia.poll.id = pollId;
              this.appPollsManager.savePoll(inputMedia.poll, {
                  _: 'pollResults',
                  total_voters: 0,
                  pFlags: {},
                  recent_voters: []
              });
              const {poll, results} = this.appPollsManager.getPoll(pollId);
              media = {
                  _: 'messageMediaPoll',
                  poll,
                  results
              };
              break;
          }
          case 'inputMediaPhoto': {
              media = {
                  _: 'messageMediaPhoto',
                  photo: this.appPhotosManager.getPhoto(inputMedia.id.id),
                  pFlags: pickKeys(inputMedia.pFlags, ['spoiler'])
              };
              break;
          }
          case 'inputMediaDocument': {
              const doc = this.appDocsManager.getDoc(inputMedia.id.id);
              media = {
                  _: 'messageMediaDocument',
                  document: doc,
                  pFlags: pickKeys(inputMedia.pFlags, ['spoiler'])
              };
              break;
          }
          case 'inputMediaContact': {
              media = {
                  _: 'messageMediaContact',
                  phone_number: inputMedia.phone_number,
                  first_name: inputMedia.first_name,
                  last_name: inputMedia.last_name,
                  user_id: (_a = inputMedia.user_id) !== null && _a !== void 0 ? _a : '0',
                  vcard: inputMedia.vcard
              };
              break;
          }
          case 'inputMediaGeoPoint': {
              media = {
                  _: 'messageMediaGeo',
                  geo: options.geoPoint
              };
              break;
          }
          case 'inputMediaGeoLive': {
              media = {
                  _: 'messageMediaGeoLive',
                  geo: options.geoPoint,
                  heading: inputMedia.heading,
                  period: inputMedia.period,
                  proximity_notification_radius: inputMedia.proximity_notification_radius,
                  pFlags: {
                      heading: inputMedia.heading,
                      proximity_notification_radius: inputMedia.proximity_notification_radius
                  }
              };
              break;
          }
          case 'inputMediaVenue': {
              media = {
                  _: 'messageMediaVenue',
                  geo: options.geoPoint,
                  title: inputMedia.title,
                  address: inputMedia.address,
                  provider: inputMedia.provider,
                  venue_id: inputMedia.venue_id,
                  venue_type: inputMedia.venue_type
              };
              break;
          }
          case 'inputMediaPhotoExternal': {
              if(noOutgoingMessage) {
                  break;
              }
              media = {
                  _: 'messageMediaPhotoExternal',
                  photo: options.webDocument
              };
              break;
          }
          case 'inputMediaDocumentExternal': {
              if(noOutgoingMessage) {
                  break;
              }
              media = {
                  _: 'messageMediaDocumentExternal',
                  document: options.webDocument
              };
              break;
          }
          case 'inputMediaStory': {
              media = {
                  _: 'messageMediaStory',
                  id: inputMedia.id,
                  pFlags: {},
                  peer: this.appPeersManager.getOutputPeer(this.appPeersManager.getPeerId(inputMedia.peer))
              };
              break;
          }
          case 'inputMediaTodo': {
              media = {
                  _: 'messageMediaToDo',
                  todo: inputMedia.todo
              };
              break;
          }
          case 'inputMediaStakeDice':
          case 'inputMediaDice': {
              media = {
                  _: 'messageMediaDice',
                  emoticon: inputMedia._ === 'inputMediaStakeDice' ? '🎲' : inputMedia.emoticon,
                  value: 0
              };
              break;
          }
          case 'messageMediaPending': {
              media = inputMedia.messageMedia;
              break;
          }
      }
      message.media = media;
      const toggleError = (error, repayRequest) => {
          this.onMessagesSendError([message], error, repayRequest);
          this.rootScope.dispatchEvent('messages_pending');
      };
      if(this.isOffline() && !noOutgoingMessage) {
          message.send = () => {
              message.promise.resolve();
              return Promise.resolve();
          };
          this.beforeMessageSending(message, {
              isScheduled: !!options.scheduleDate || undefined,
              threadId: options.threadId,
              clearDraft: options.clearDraft,
              sequential: true,
              noOutgoingMessage,
              confirmedPaymentResult: options.confirmedPaymentResult
          });
          const outboxItem = await this.getOfflineOutbox().enqueue({
              kind: 'send_other',
              peerId,
              threadId: options.threadId,
              randomId: message.random_id,
              tempMid: message.id,
              payload: {
                  peerId,
                  inputMedia,
                  randomId: message.random_id,
                  tempMid: message.id,
                  messageText: message.message || '',
                  isScheduled: !!options.scheduleDate,
                  options: pickKeys(options, SERIALIZABLE_SEND_OPTIONS),
                  messageSnapshot: sanitizeOutboxValue(message)
              }
          });
          message.offlineOutboxId = outboxItem.id;
          return message.promise;
      }
      message.send = () => {
          var _a;
          const paidStars = ((_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.starsAmount) || undefined;
          const sendNow = () => {
              const sentRequestOptions = createPendingAfterRequestOptions(this.pendingAfterMsgs, peerId);
              const sendAs = options.sendAsPeerId ? this.appPeersManager.getInputPeerById(options.sendAsPeerId) : undefined;
              let apiPromise;
              if(options.viaBotId) {
                  apiPromise = this.apiManager.invokeApiAfter('messages.sendInlineBotResult', {
                      peer: this.appPeersManager.getInputPeerById(peerId),
                      random_id: message.random_id,
                      reply_to: options.replyTo,
                      query_id: options.queryId,
                      id: options.resultId,
                      clear_draft: options.clearDraft,
                      schedule_date: options.scheduleDate,
                      silent: options.silent,
                      send_as: sendAs,
                      allow_paid_stars: paidStars
                  }, sentRequestOptions);
              }
              else {
                  apiPromise = this.apiManager.invokeApiAfter('messages.sendMedia', {
                      peer: this.appPeersManager.getInputPeerById(peerId),
                      media: inputMedia,
                      random_id: message.random_id,
                      reply_to: options.replyTo,
                      message: message.message,
                      entities: undefined,
                      clear_draft: options.clearDraft,
                      schedule_date: options.scheduleDate,
                      schedule_repeat_period: options.scheduleRepeatPeriod || undefined,
                      silent: options.silent,
                      send_as: sendAs,
                      update_stickersets_order: options.updateStickersetOrder,
                      allow_paid_stars: paidStars
                  }, sentRequestOptions);
              }
              return trackPendingAfterMessage(this.pendingAfterMsgs, peerId, sentRequestOptions, apiPromise);
          };
          return this.enqueueSlowModeSend({
              peerId,
              messages: [message],
              scheduleDate: options.scheduleDate,
              execute: sendNow
          }).then((updates) => {
              var _a;
              if(!updates) {
                  promise.resolve();
                  return;
              }
              if(updates.updates) {
                  updates.updates.forEach((update) => {
                      if(update._ === 'updateDraftMessage') {
                          update.local = true;
                      }
                  });
              }
              this.apiUpdatesManager.processUpdateMessage(updates);
              this.apiUpdatesManager.processPaidMessageUpdate({
                  paidStars,
                  wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
              });
              promise.resolve();
          }, (error) => {
              var _a;
              const repayRequest = this.repayRequestHandler.tryRegisterRequest({
                  error,
                  paidStars,
                  messageCount: 1,
                  repayCallback: (override) => {
                      this.cancelPendingMessage(message.random_id);
                      this.sendOther(Object.assign(Object.assign({}, options), override));
                  },
                  wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
              });
              toggleError(error, repayRequest);
              promise.resolve(sendRefusal(error));
          });
      };
      this.beforeMessageSending(message, {
          isScheduled: !!options.scheduleDate || undefined,
          threadId: options.threadId,
          clearDraft: options.clearDraft,
          sequential: true,
          noOutgoingMessage,
          confirmedPaymentResult: options.confirmedPaymentResult
      });
      const promise = message.promise;
      return promise;
  }

  getMediaTempId() {
      return this.mediaTempId++;
  }

  toggleError(message, error, repayRequest) {
      this.onMessagesSendError([message], error, repayRequest);
      this.rootScope.dispatchEvent('messages_pending');
  }
}
