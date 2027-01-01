import deferredPromise from '@helpers/cancellablePromise';
import {randomLong} from '@helpers/random';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import makeError from '@helpers/makeError';
import callbackify from '@helpers/callbackify';
import canMessageHaveFactCheck from '@appManagers/utils/messages/canMessageHaveFactCheck';
import {getInputRichMessage, getInputAiComposeTone} from '@appManagers/messages/shared';

function modifyTodoMessage(manager, peerId, mid, mutate) {
  const storage = manager.getHistoryMessagesStorage(peerId);
  const message = manager.getMessageFromStorage(storage, mid);
  if(!message || manager.isEphemeralMessage(message)) {
    return false;
  }
  manager.modifyMessage(message, mutate, storage);
  manager.rootScope.dispatchEvent('message_edit', {
    storageKey: storage.key,
    peerId,
    mid,
    message
  });
  return true;
}

export class MessagesFeaturesAndActionsMixin {
  async transcribeAudio(message, noPending) {
      if(this.isEphemeralMessage(message)) {
          throw makeError('MESSAGE_ID_INVALID');
      }
      const {id, peerId} = message;
      const process = (result) => {
          if(result.transcription_id) {
              const key = `${peerId}_${message.mid}`;
              this.transcriptionIds.set(key, result.transcription_id);
              message.transcription_id = result.transcription_id;
          }
          this.apiUpdatesManager.processLocalUpdate({
              _: 'updateTranscribedAudio',
              msg_id: message.id,
              peer: this.appPeersManager.getOutputPeer(peerId),
              pFlags: result.pFlags,
              text: result.text,
              transcription_id: result.transcription_id
          });
          return result;
      };
      const key = `${peerId}_${message.mid}`;
      let promise;
      if(noPending) {
          promise = this.waitingTranscriptions.get(key);
          if(!promise) {
              this.waitingTranscriptions.set(key, promise = deferredPromise());
              promise.finally(() => {
                  this.waitingTranscriptions.delete(key);
              });
          }
      }
      const ret = this.apiManager.invokeApiSingleProcess({
          method: 'messages.transcribeAudio',
          params: {
              peer: this.appPeersManager.getInputPeerById(peerId),
              msg_id: id
          },
          processResult: process,
          processError: (error) => {
              if(error.type === 'TRANSCRIPTION_FAILED' || error.type === 'MSG_VOICE_MISSING') {
                  process({
                      _: 'messages.transcribedAudio',
                      transcription_id: 0,
                      text: '',
                      pFlags: {}
                  });
              }
              throw error;
          }
      });
      return promise || ret;
  }

  getTranscriptionState(message) {
      if(!message || this.isEphemeralMessage(message)) {
          return;
      }
      const key = `${message.peerId}_${message.mid}`;
      const transcriptionId = message.transcription_id || this.transcriptionIds.get(key);
      if(!transcriptionId) {
          return;
      }
      return {
          transcriptionId,
          rated: this.ratedTranscriptions.has(String(transcriptionId))
      };
  }

  rateTranscribedAudio(message, good) {
      const state = this.getTranscriptionState(message);
      if(!state || state.rated) {
          return Promise.resolve(false);
      }
      const key = `${message.peerId}_${message.mid}`;
      const pending = this.pendingTranscriptionRatings.get(key);
      if(pending) {
          return pending;
      }
      const promise = this.apiManager.invokeApi('messages.rateTranscribedAudio', {
          peer: this.appPeersManager.getInputPeerById(message.peerId),
          msg_id: message.id,
          transcription_id: state.transcriptionId,
          good: !!good
      }).then(() => {
          this.ratedTranscriptions.add(String(state.transcriptionId));
          this.rootScope.dispatchEvent('message_transcription_rated', {
              peerId: message.peerId,
              mid: message.mid,
              good: !!good
          });
          return true;
      }).finally(() => {
          this.pendingTranscriptionRatings.delete(key);
      });
      this.pendingTranscriptionRatings.set(key, promise);
      return promise;
  }

  exportMessageLink({peerId, mid, isThread = false, grouped = true}) {
      if(!this.appPeersManager.isChannel(peerId)) {
          return Promise.resolve();
      }
      const flags = (grouped ? 1 : 0) | (isThread ? 2 : 0);
      return this.apiManager.invokeApiSingle('channels.exportMessageLink', {
          flags,
          grouped: grouped || undefined,
          thread: isThread || undefined,
          channel: this.appChatsManager.getChannelInput(peerId.toChatId()),
          id: getServerMessageId(mid)
      }).then((result) => result === null || result === void 0 ? void 0 : result.link);
  }

  getRichMessage(peerId, mid) {
      const key = `${peerId}_${mid}`;
      const cached = this.richMessages.get(key);
      if(cached) {
          return cached;
      }
      const serverMessageId = getServerMessageId(mid);
      const promise = this.apiManager.invokeApi('messages.getRichMessage', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          id: serverMessageId
      }, {
          noErrorBox: true
      }).then((result) => {
          const messages = result._ === 'messages.messagesNotModified' ? [] : result.messages;
          if(result._ !== 'messages.messagesNotModified') {
              this.saveApiResult(result);
          }
          const message = messages.find((message) => ((message === null || message === void 0 ? void 0 : message._) === 'message' &&
              message.id === serverMessageId &&
              message.rich_message));
          return message === null || message === void 0 ? void 0 : message.rich_message;
      }, (error) => {
          this.richMessages.delete(key);
          throw error;
      });
      this.richMessages.set(key, promise);
      return promise;
  }

  translateRichMessage({peerId, mids, text, toLang, tone}) {
      const hasMessageSource = peerId !== undefined || mids !== undefined;
      const hasTextSource = text !== undefined;
      if(!toLang || hasMessageSource === hasTextSource) {
          return Promise.reject(makeError('MESSAGE_ID_INVALID'));
      }
      const ids = hasMessageSource ? (mids || []).map((mid) => getServerMessageId(mid)) : undefined;
      if(hasMessageSource && (!ids.length || !peerId)) {
          return Promise.reject(makeError('MESSAGE_ID_INVALID'));
      }
      const flags = (hasMessageSource ? 1 : 0) | (hasTextSource ? 2 : 0) | (tone ? 4 : 0);
      const textInputs = hasTextSource ? (Array.isArray(text) ? text : [text]).map(getInputRichMessage) : undefined;
      return this.apiManager.invokeApiSingle('messages.translateRichMessage', {
          flags,
          peer: hasMessageSource ? this.appPeersManager.getInputPeerById(peerId) : undefined,
          id: ids,
          text: textInputs,
          to_lang: toLang,
          tone
      }).then((result) => {
          this.rootScope.dispatchEvent('rich_message_translated', {
              peerId,
              mids: ids,
              result
          });
          return result;
      });
  }

  composeRichMessageWithAI({text, proofread, emojify, translateToLang, tone}) {
      const inputText = getInputRichMessage(text);
      if(!proofread && !emojify && !translateToLang && !tone) {
          return Promise.reject(makeError('MESSAGE_ID_INVALID'));
      }
      if((translateToLang || tone) && !inputText) {
          return Promise.reject(makeError('MESSAGE_ID_INVALID'));
      }
      const flags = (proofread ? 1 : 0) |
          (translateToLang ? 2 : 0) |
          (tone ? 4 : 0) |
          (emojify ? 8 : 0) |
          (inputText ? 16 : 0);
      return this.apiManager.invokeApiSingle('messages.composeRichMessageWithAI', {
          flags,
          proofread: proofread || undefined,
          emojify: emojify || undefined,
          text: inputText,
          translate_to_lang: translateToLang,
          tone: getInputAiComposeTone(tone)
      }).then((result) => {
          this.rootScope.dispatchEvent('rich_message_ai_composed', {result});
          return result;
      });
  }

  setChatTheme(peerId, theme) {
      if(typeof theme === 'string') {
          theme = theme ? {_: 'inputChatTheme', emoticon: theme} : {_: 'inputChatThemeEmpty'};
      }
      if(!theme) {
          theme = {_: 'inputChatThemeEmpty'};
      }
      return this.apiManager.invokeApi('messages.setChatTheme', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          theme
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
          this.rootScope.dispatchEvent('chat_theme_update', {peerId, theme});
          return updates;
      });
  }

  setChatWallPaper(peerId, {forBoth, revert, wallpaper, settings, id} = {}) {
      const flags = (wallpaper ? 1 : 0) |
          (id !== undefined ? 2 : 0) |
          (settings ? 4 : 0) |
          (forBoth ? 8 : 0) |
          (revert ? 16 : 0);
      return this.apiManager.invokeApi('messages.setChatWallPaper', {
          flags,
          for_both: forBoth || undefined,
          revert: revert || undefined,
          peer: this.appPeersManager.getInputPeerById(peerId),
          wallpaper,
          settings,
          id
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
          this.rootScope.dispatchEvent('chat_wallpaper_update', {peerId, wallpaper, settings, id, revert});
          return updates;
      });
  }

  sendScreenshotNotification({peerId, replyTo, replyToMsgId, threadId, randomId = randomLong()}) {
      if(!replyTo) {
          replyTo = this.getInputReplyTo({peerId, replyToMsgId, threadId});
      }
      if(!replyTo) {
          return Promise.reject(makeError('REPLY_MESSAGE_ID_INVALID'));
      }
      return this.apiManager.invokeApi('messages.sendScreenshotNotification', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          reply_to: replyTo,
          random_id: randomId
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
          return updates;
      });
  }

  deletePollAnswer({peerId, mid, option}) {
      if(!peerId || mid === undefined || option === undefined) {
          return Promise.reject(makeError('MESSAGE_ID_INVALID'));
      }
      return this.apiManager.invokeApiSingle('messages.deletePollAnswer', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          msg_id: getServerMessageId(mid),
          option
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
          return updates;
      });
  }

  reportMessages(peerId, mids, option, message = '') {
      const normalizedMessage = message ?? '';
      const ephemeralMids = mids.filter((mid) => (this.isEphemeralMessageId(mid) ||
          this.isEphemeralMessage(this.getMessageByPeer(peerId, mid))));
      if(ephemeralMids.length) {
          if(mids.length !== 1) {
              return Promise.reject(makeError('UNKNOWN'));
          }
          return this.reportEphemeralMessage(peerId, ephemeralMids[0], option, normalizedMessage);
      }
      return this.apiManager.invokeApiSingle('messages.report', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          id: mids.map((mid) => getServerMessageId(mid)),
          option,
          message: normalizedMessage
      });
  }

  reportSpamMessages(peerId, participantPeerId, mids) {
      mids = mids.filter((mid) => (!this.isEphemeralMessageId(mid) &&
          !this.isEphemeralMessage(this.getMessageByPeer(peerId, mid))));
      if(!mids.length) {
          return Promise.resolve();
      }
      return this.apiManager.invokeApiSingle('channels.reportSpam', {
          channel: this.appChatsManager.getChannelInput(peerId.toChatId()),
          participant: this.appPeersManager.getInputPeerById(participantPeerId),
          id: mids.map((mid) => getServerMessageId(mid))
      });
  }

  async unblockBot(botId) {
      if(await this.appProfileManager.isUserBlocked(botId)) {
          await this.appUsersManager.toggleBlock(botId.toPeerId(false), false);
      }
  }

  async addBotToChat(botId, chatId, startParam) {
      if(startParam) {
          await this.startBot(botId, chatId, startParam);
          return;
      }
      let promise;
      if(this.appChatsManager.isChannel(chatId)) {
          promise = this.appChatsManager.inviteToChannel(chatId, [botId]);
      }
      else {
          promise = this.appChatsManager.addChatUser(chatId, botId, 0);
      }
      await promise.catch((error) => {
          if((error === null || error === void 0 ? void 0 : error.type) === 'USER_ALREADY_PARTICIPANT') {
              error.handled = true;
              return;
          }
          throw error;
      });
  }

  async startBot(botId, chatId, startParam) {
      const peerId = chatId ? chatId.toPeerId(true) : botId.toPeerId();
      if(!chatId) {
          await this.unblockBot(botId);
      }
      if(startParam) {
          const randomId = randomLong();
          await this.apiManager.invokeApi('messages.startBot', {
              bot: this.appUsersManager.getUserInput(botId),
              peer: this.appPeersManager.getInputPeerById(peerId),
              random_id: randomId,
              start_param: startParam
          }).then((updates) => {
              this.apiUpdatesManager.processUpdateMessage(updates);
          });
          return;
      }
      if(chatId) {
          await this.addBotToChat(botId, chatId);
          return;
      }
      await this.sendText({
          peerId,
          text: '/start'
      });
  }

  blockFromReplies(mid, {deleteMessage = false, deleteHistory = false, reportSpam = false} = {}) {
      const msgId = getServerMessageId(mid);
      if(!msgId) {
          return Promise.reject(makeError('MESSAGE_ID_REQUIRED'));
      }
      const flags = (deleteMessage ? 1 : 0) | (deleteHistory ? 2 : 0) | (reportSpam ? 4 : 0);
      return this.apiManager.invokeApi('contacts.blockFromReplies', {
          flags,
          delete_message: deleteMessage || undefined,
          delete_history: deleteHistory || undefined,
          report_spam: reportSpam || undefined,
          msg_id: msgId
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
          return updates;
      });
  }

  sendBotRequestedPeer(peerId, buttonId, requestedPeerIds, source) {
      if('mid' in source &&
          (this.isEphemeralMessageId(source.mid) ||
              this.isEphemeralMessage(this.getMessageByPeer(peerId, source.mid)))) {
          return Promise.resolve();
      }
      return this.apiManager.invokeApi('messages.sendBotRequestedPeer', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          msg_id: 'mid' in source ? getServerMessageId(source.mid) : undefined,
          webapp_req_id: 'webappReqId' in source ? source.webappReqId : undefined,
          button_id: buttonId,
          requested_peers: requestedPeerIds.map((peerId) => this.appPeersManager.getInputPeerById(peerId))
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
      });
  }

  reportSpam(peerId) {
      return this.apiManager.invokeApi('messages.reportSpam', {
          peer: this.appPeersManager.getInputPeerById(peerId)
      });
  }

  reportMusicListen(id, listenedDuration) {
      return this.apiManager.invokeApi('messages.reportMusicListen', {
          id,
          listened_duration: listenedDuration
      });
  }

  canUpdateFactCheck(peerId, mid) {
      if(!this.appPeersManager.isBroadcast(peerId)) {
          return false;
      }
      const message = this.getMessageByPeer(peerId, mid);
      if(!canMessageHaveFactCheck(message)) {
          return false;
      }
      return callbackify(this.apiManager.getAppConfig(), (appConfig) => {
          return !!appConfig.can_edit_factcheck;
      });
  }

  updateFactCheck(peerId, mid, text) {
      let promise;
      if(!text) {
          promise = this.apiManager.invokeApi('messages.deleteFactCheck', {
              peer: this.appPeersManager.getInputPeerById(peerId),
              msg_id: getServerMessageId(mid)
          });
      }
      else {
          promise = this.apiManager.invokeApi('messages.editFactCheck', {
              peer: this.appPeersManager.getInputPeerById(peerId),
              msg_id: getServerMessageId(mid),
              text
          });
      }
      return promise.then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
      });
  }

  getFactCheck(peerId, mid) {
      const message = this.getMessageByPeer(peerId, mid);
      if(message && message.factcheck && !message.factcheck.pFlags.need_check) {
          return message.factcheck;
      }
      return this.factCheckBatcher.addToBatch(peerId, mid);
  }

  async processFactCheckBatch(batch) {
      for(const [peerId, midsMap] of batch) {
          const mids = [...midsMap.keys()].slice(0, 100);
          try {
              const result = await this.apiManager.invokeApi('messages.getFactCheck', {
                  peer: this.appPeersManager.getInputPeerById(peerId),
                  msg_id: mids.map((mid) => getServerMessageId(mid))
              });
              result.forEach((factCheck, idx) => {
                  const mid = mids[idx];
                  const message = this.getMessageByPeer(peerId, mid);
                  if(message) {
                      this.modifyMessage(message, (message) => {
                          message.factcheck = factCheck;
                      });
                  }
                  const promise = midsMap.get(mid);
                  promise.resolve(factCheck);
                  midsMap.delete(mid);
              });
          }
          catch(err) {
              mids.forEach((mid) => {
                  const promise = midsMap.get(mid);
                  promise.reject(err);
                  midsMap.delete(mid);
              });
          }
          if(!midsMap.size) {
              batch.delete(peerId);
          }
      }
  }

  reportSponsoredMessage(randomId, option) {
      return this.apiManager.invokeApi('messages.reportSponsoredMessage', {
          random_id: randomId,
          option
      });
  }

  async getSponsoredMessage(peerId) {
      // return Promise.resolve({
      //   '_': 'messages.sponsoredMessages',
      //   'posts_between': 5,
      //   'messages': Array.from({length: 5}, () => ({
      //     '_': 'sponsoredMessage',
      //     'pFlags': {},
      //     'flags': 9,
      //     'random_id': new Uint8Array([80, 5, 249, 174, 44, 73, 173, 14, 246, 81, 187, 182, 223, 5, 4, 128]),
      //     'from_id': {
      //       '_': 'peerUser',
      //       'user_id': 983000232
      //     },
      //     'message': 'This is a long sponsored message. In fact, it has the maximum length allowed on the platform – 160 characters 😬😬. It\'s promoting a bot with a start parameter.' + peerId,
      //     'url': 'https://t.me/QuizBot?start=GreatMinds',
      //     'title': 'QuizBot',
      //     'button_text': 'Start'
      //   })),
      //   'chats': [],
      //   'users': [
      //     {
      //       '_': 'user',
      //       'pFlags': {
      //         'bot': true,
      //         'verified': true,
      //         'apply_min_photo': true
      //       },
      //       'flags': 34226219,
      //       'id': 983000232,
      //       'access_hash': '-294959558742535650',
      //       'first_name': 'Quiz Bot',
      //       'username': 'QuizBot',
      //       'photo': {
      //         '_': 'userProfilePhoto',
      //         'pFlags': {},
      //         'flags': 2,
      //         'photo_id': '4221953848856651689',
      //         'stripped_thumb': new Uint8Array([1, 8, 8, 155, 247, 95, 103, 255, 0, 110, 138, 40, 174, 132, 142, 6, 238, 127]),
      //         'dc_id': 2
      //       },
      //       'bot_info_version': 11,
      //       'bot_inline_placeholder': 'Search a quiz...',
      //       'sortName': 'quiz bot'
      //     }
      //   ]
      // });
      // * don't show sponsored messages in own channels
      if(!peerId.isUser() && (await this.canSendToPeer(peerId))) {
          return Promise.resolve({
              _: 'messages.sponsoredMessagesEmpty'
          });
      }
      const promise = this.apiManager.invokeApiCacheable('messages.getSponsoredMessages', {
          peer: this.appPeersManager.getInputPeerById(peerId)
      }, {cacheSeconds: 300});
      return promise.then((sponsoredMessages) => {
          if(sponsoredMessages._ !== 'messages.sponsoredMessages') {
              return sponsoredMessages;
          }
          this.appPeersManager.saveApiPeers(sponsoredMessages);
          const sponsoredMessage = sponsoredMessages.messages.shift();
          sponsoredMessages.messages.push(sponsoredMessage);
          sponsoredMessages.messages.forEach((sponsoredMessage) => {
              if(sponsoredMessage.photo) {
                  sponsoredMessage.photo = this.appPhotosManager.savePhoto(sponsoredMessage.photo);
              }
              if(sponsoredMessage.media) {
                  this.saveMessageMedia(sponsoredMessage, 'media', undefined);
              }
              // sponsoredMessage.pFlags.can_report = true;
          });
          return sponsoredMessages;
      });
  }

  viewSponsoredMessage(randomId) {
      return this.apiManager.invokeApiSingle('messages.viewSponsoredMessage', {
          random_id: randomId
      });
  }

  clickSponsoredMessage(randomId) {
      return this.apiManager.invokeApiSingle('messages.clickSponsoredMessage', {
          random_id: randomId
      });
  }

  async updateTodo(params) {
      let oldItem;
      const updated = modifyTodoMessage(this, params.peerId, params.mid, (message) => {
          const checklist = message.media;
          if(!checklist.completions)
              checklist.completions = [];
          const now = Date.now() / 1000;
          if(params.action === 'complete') {
              const existing = checklist.completions.findIndex((completion) => completion.id === params.taskId);
              if(existing !== -1) {
                  checklist.completions.splice(existing, 1);
              }
              checklist.completions.push({
                  _: 'todoCompletion',
                  id: params.taskId,
                  completed_by: this.appPeersManager.getOutputPeer(this.rootScope.myId),
                  date: now
              });
          }
          else {
              const existing = checklist.completions.findIndex((completion) => completion.id === params.taskId);
              if(existing !== -1) {
                  oldItem = checklist.completions[existing];
                  checklist.completions.splice(existing, 1);
              }
          }
      });
      if(!updated) {
          return;
      }
      const key = `${params.peerId}:${params.mid}`;
      this.checklistBatcher.addToBatch(key, {taskId: params.taskId, oldItem, action: params.action});
  }

  async appendTodo(params) {
      const updated = modifyTodoMessage(this, params.peerId, params.mid, (message) => {
          const checklist = message.media;
          checklist.todo.list.push(...params.tasks);
      });
      if(!updated) {
          return;
      }
      await this.apiManager.invokeApiSingleProcess({
          method: 'messages.appendTodoList',
          params: {
              peer: this.appPeersManager.getInputPeerById(params.peerId),
              msg_id: getServerMessageId(params.mid),
              list: params.tasks
          },
          processResult: (updates) => {
              this.apiUpdatesManager.processUpdateMessage(updates);
          }
      });
  }

  async processChecklistBatch(batch) {
      for(const [key, list] of batch) {
          const [peerId, mid] = key.split(':').map(Number);
          const completedIds = new Set();
          const incompletedIds = new Set();
          const incompletedItems = new Map();
          for(const [{taskId, oldItem, action}, promise] of list) {
              promise.resolve();
              if(action === 'complete') {
                  incompletedIds.delete(taskId);
                  incompletedItems.delete(taskId);
                  completedIds.add(taskId);
              }
              else {
                  completedIds.delete(taskId);
                  incompletedIds.add(taskId);
                  if(oldItem) {
                      incompletedItems.set(taskId, oldItem);
                  }
              }
          }
          if(!completedIds.size && !incompletedIds.size) {
              continue;
          }
          try {
              const updates = await this.apiManager.invokeApi('messages.toggleTodoCompleted', {
                  completed: Array.from(completedIds),
                  incompleted: Array.from(incompletedIds),
                  peer: this.appPeersManager.getInputPeerById(peerId),
                  msg_id: getServerMessageId(mid)
              });
              this.apiUpdatesManager.processUpdateMessage(updates);
          }
          catch(e) {
              console.error(e);
              if(e.type !== 'MESSAGE_NOT_MODIFIED') {
                  // revert
                  const reverted = modifyTodoMessage(this, peerId, mid, (message) => {
                      const checklist = message.media;
                      if(!checklist.completions)
                          checklist.completions = [];
                      for(const oldItem of incompletedItems.values()) {
                          checklist.completions.push(oldItem);
                      }
                      for(const taskId of completedIds) {
                          const idx = checklist.completions.findIndex((completion) => completion.id === taskId);
                          if(idx !== -1) {
                              checklist.completions.splice(idx, 1);
                          }
                      }
                  });
                  if(!reverted) {
                      return;
                  }
              }
          }
      }
      batch.clear();
  }
}
