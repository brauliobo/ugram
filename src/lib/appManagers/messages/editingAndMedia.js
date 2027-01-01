import deferredPromise from '@helpers/cancellablePromise';
import tsNow from '@helpers/tsNow';
import {SliceEnd} from '@helpers/slicedArray';
import {THUMB_TYPE_FULL} from '@appManagers/constants';
import forEachReverse from '@helpers/array/forEachReverse';
import deepEqual from '@helpers/object/deepEqual';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import getFileNameForUpload from '@helpers/getFileNameForUpload';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import pickKeys from '@helpers/object/pickKeys';
import {attachUploadedMediaThumb, buildUploadedInputMedia} from '@appManagers/messages/shared';
import copy from '@helpers/object/copy';
import {getOfflineSafeConfig, sanitizeOutboxValue} from '@/ugram/storage/offlineOutbox';

function handleMessageEditError(error) {
  if(error?.type === 'MESSAGE_NOT_MODIFIED') {
    error.handled = true;
    return;
  }
  if(error?.type === 'MESSAGE_EMPTY') {
    error.handled = true;
  }
  throw error;
}

export class MessagesEditingAndMediaMixin {
  dispatchMessageEditEvent(message, storageKey = message.storageKey) {
      if(this.isEphemeralMessage(message)) {
          this.rootScope.dispatchEvent('ephemeral_history_edit', {
              storageKey,
              peerId: message.peerId,
              mid: message.mid,
              message
          });
          return;
      }
      this.rootScope.dispatchEvent('message_edit', {
          storageKey,
          peerId: message.peerId,
          mid: message.mid,
          message
      });
  }

  editById({peerId, messageId, scheduled, text, media, attachment, ...options}) {
      const message = scheduled ? this.getScheduledMessageByPeer(peerId, messageId) : this.getMessageByPeer(peerId, messageId);
      if(!message) throw new Error('Message to edit is no longer available');
      if(attachment) return this.editMessageMedia({message, text, sendFileDetails: attachment, options});
      return this.editMessage(message, text, {...options, newMedia: media});
  }

  editMessage(message, text, options = {}) {
      /* if(!this.canEditMessage(messageId)) {
        return Promise.reject({type: 'MESSAGE_EDIT_FORBIDDEN'});
      } */
      if(this.isEphemeralMessage(message)) {
          return Promise.reject({type: 'MESSAGE_EDIT_FORBIDDEN'});
      }
      const {mid, peerId} = message;
      let entities = options.entities || [];
      if(text) {
          [text, entities] = parseMarkdown(text, entities);
      }
      const sendEntities = this.getInputEntities(entities);
      if(this.hasOfflineOutboxPendingSend?.(peerId, mid)) {
          const storage = message.pFlags?.is_scheduled ?
              this.getScheduledMessagesStorage(peerId) :
              this.getHistoryMessagesStorage(peerId);
          const storedMsg = this.getMessageFromStorage(storage, mid) || message;
          this.modifyMessage(storedMsg, (m) => {
              m.message = text;
              m.entities = entities;
              if(options.invertMedia !== undefined) {
                  m.pFlags = Object.assign({}, m.pFlags);
                  if(options.invertMedia) {
                      m.pFlags.invert_media = true;
                  }
                  else {
                      delete m.pFlags.invert_media;
                  }
              }
              if(options.noWebPage && m.media?._ === 'messageMediaWebPage') {
                  delete m.media;
              }
          }, storage);
          this.dispatchMessageEditEvent(storedMsg, storage.key);
          return this.getOfflineOutbox().patchPendingSend(peerId, mid, {
              text,
              caption: text,
              entities,
              sendEntities,
              noWebPage: options.noWebPage,
              invertMedia: options.invertMedia
          }).then(() => undefined);
      }
      if(message.pFlags.is_outgoing) {
          return this.invokeAfterMessageIsSent(mid, 'edit', (message) => {
              // this.log('invoke editMessage callback', message);
              return this.editMessage(message, text, options);
          });
      }
      const inputMediaWebPage = this.getInputMediaWebPage(options);
      const schedule_date = options.scheduleDate || (message.pFlags.is_scheduled ? message.date : undefined);
      if(this.isOffline()) {
          const originalMessage = sanitizeOutboxValue(copy(message));
          const editedMessage = copy(message);
          editedMessage.message = text;
          editedMessage.entities = entities;
          editedMessage.edit_date = tsNow(true) + (this.timeManager?.getServerTimeOffset?.() || 0);
          if(options.invertMedia !== undefined) {
              editedMessage.pFlags = Object.assign({}, editedMessage.pFlags);
              if(options.invertMedia) {
                  editedMessage.pFlags.invert_media = true;
              }
              else {
                  delete editedMessage.pFlags.invert_media;
              }
          }
          if(options.noWebPage && editedMessage.media?._ === 'messageMediaWebPage') {
              delete editedMessage.media;
          }
          this.runTempUpdateForMessageEdit(editedMessage);
          return this.getOfflineOutbox().enqueue({
              kind: 'edit_message',
              coalesceKey: `edit:${peerId}:${mid}`,
              peerId,
              payload: {
                  peerId,
                  mid,
                  id: message.id,
                  text,
                  entities,
                  sendEntities,
                  media: inputMediaWebPage || options.newMedia,
                  noWebPage: options.noWebPage,
                  scheduleDate: schedule_date,
                  scheduleRepeatPeriod: options.scheduleRepeatPeriod || undefined,
                  invertMedia: options.invertMedia,
                  originalMessage
              }
          }).then(() => undefined);
      }
      return this.apiManager.invokeApi('messages.editMessage', Object.assign({peer: this.appPeersManager.getInputPeerById(peerId), id: message.id, message: text, media: options.newMedia, entities: sendEntities, no_webpage: options.noWebPage, schedule_date, schedule_repeat_period: options.scheduleRepeatPeriod || undefined, invert_media: options.invertMedia}, (inputMediaWebPage ? {media: inputMediaWebPage} : {}))).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
      }, (error) => {
          this.log.error('editMessage error:', error);
          handleMessageEditError(error);
      });
  }

  async replayOfflineEditMessage(item) {
      const {peerId, id, text, sendEntities, media, noWebPage, scheduleDate, scheduleRepeatPeriod, invertMedia} = item.payload;
      try {
          const updates = await this.apiManager.invokeApi('messages.editMessage', {
              peer: this.appPeersManager.getInputPeerById(peerId),
              id,
              message: text,
              media,
              entities: sendEntities,
              no_webpage: noWebPage,
              schedule_date: scheduleDate,
              schedule_repeat_period: scheduleRepeatPeriod,
              invert_media: invertMedia
          });
          this.apiUpdatesManager.processUpdateMessage(updates);
      }
      catch(error) {
          this.log.error('replayOfflineEditMessage error:', error);
          handleMessageEditError(error);
      }
  }

  getMessageEditData(peerId, mid) {
      if(peerId && typeof peerId === 'object') {
          mid = peerId.mid;
          peerId = peerId.peerId;
      }
      return this.apiManager.invokeApiSingle('messages.getMessageEditData', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          id: getServerMessageId(mid)
      });
  }

  async editMessageMedia({message, text, sendFileDetails, options = {}}) {
      let {file} = sendFileDetails;
      const {peerId} = message;
      const originalMessage = structuredClone(message);
      const isDocument = !(file instanceof File) && !(file instanceof Blob);
      if(isDocument) {
          file = this.appDocsManager.getDoc(file.id) || file;
      }
      let caption = text || '';
      let entities = options.entities || [];
      if(caption) {
          [caption, entities] = parseMarkdown(caption, entities);
      }
      const mediaTempId = this.mediaTempId++;
      const {photo, document, attachType, actionName, fileType, apiFileName, attributes} = this.makeDocumentAndMetaForSendingFile(Object.assign({file,
          isDocument,
          mediaTempId,
          entities, isMedia: options.isMedia}, pickKeys(sendFileDetails, [
          'strippedBytes',
          'width',
          'height',
          'objectURL',
          'objectURLBlob',
          'duration',
          'thumb',
          'isAnimated',
          'audioTitle',
          'audioPerformer'
      ])));
      const {deferred: sentDeferred, uploadingFileName} = this.makeMediaUploadDeferred({file});
      const media = isDocument ? undefined : {
          _: photo ? 'messageMediaPhoto' : 'messageMediaDocument',
          pFlags: {},
          // preloader,
          photo,
          document
      };
      if(options.invertMedia) {
          message.pFlags.invert_media = true;
      }
      message.entities = entities;
      message.message = caption;
      message.media = isDocument ? {
          _: 'messageMediaDocument',
          pFlags: {},
          document: file
      } : media;
      message.uploadingFileName = [uploadingFileName];
      const upload = () => {
          if(isDocument) {
              const inputMedia = {
                  _: 'inputMediaDocument',
                  id: getDocumentInput(file),
                  pFlags: {}
              };
              sentDeferred.resolve(inputMedia);
          }
          else if(file instanceof File || file instanceof Blob) {
              try {
                  const uploadMediaPromise = this.uploadMediaFile(Object.assign(Object.assign({peerId}, pickKeys(sendFileDetails, ['thumb', 'spoiler'])), {file,
                      uploadingFileName,
                      fileType,
                      apiFileName,
                      attachType,
                      attributes,
                      actionName, onUploadDeferred: (uploadFileDeferred) => {
                          this.syncSentAndUploadPromises({sentDeferred, uploadFileDeferred, file});
                      }}));
                  uploadMediaPromise.then((inputMedia) => sentDeferred.resolve(inputMedia), (e) => sentDeferred.reject(e));
              }
              catch(error) {
                  sentDeferred.reject(error);
              }
          }
          return sentDeferred;
      };
      upload();
      this.runTempUpdateForMessageEdit(message);
      // Needs to be after the updateEditMessage event
      this.pendingEditingMessages.set(message.mid, {
          originalMessage,
          mediaTempId
      });
      let inputMedia;
      try {
          inputMedia = await sentDeferred;
      }
      catch(error) {
          this.revertMessageEdit(message.mid);
          throw error;
      }
      MTProtoMessagePort.getInstance().invoke('log', {m: 'my-debug', inputMedia});
      const callInvoke = (message) => this.invokeEditMessageMedia({
          message,
          inputMedia,
          entities,
          scheduleDate: options.scheduleDate,
          invertMedia: options.invertMedia
      });
      if(!message.pFlags.is_outgoing) {
          return callInvoke(message);
      }
      return this.invokeAfterMessageIsSent(message.mid, 'edit', (message) => {
          if((message === null || message === void 0 ? void 0 : message._) !== 'message')
              return;
          return callInvoke(message);
      });
  }

  makeMediaUploadDeferred({file}) {
      const deferred = deferredPromise();
      const uploadingFileName = file instanceof Blob ? getFileNameForUpload(file) : undefined;
      if(uploadingFileName) {
          this.uploadFilePromises[uploadingFileName] = deferred;
      }
      return {deferred, uploadingFileName};
  }

  syncSentAndUploadPromises({sentDeferred, uploadFileDeferred, file}) {
      uploadFileDeferred.addNotifyListener((progress) => {
          sentDeferred.notifyAll(progress);
      });
      sentDeferred.notifyAll({done: 0, total: file.size});
  }

  async uploadMediaFile({peerId, file, uploadingFileName, fileType, apiFileName, attachType, attributes, thumb, spoiler, actionName, onUploadDeferred, onThumbnailUploadDeferred}) {
      const uploadPromise = this.apiFileManager.upload({file, fileName: uploadingFileName});
      onUploadDeferred === null || onUploadDeferred === void 0 ? void 0 : onUploadDeferred(uploadPromise);
      let thumbUploadPromise;
      if(this.canUploadThumb(attachType) && (thumb === null || thumb === void 0 ? void 0 : thumb.blob)) {
          thumbUploadPromise = this.uploadThumbAndCover({
              blob: thumb.blob,
              isCover: !!thumb.isCover,
              peer: this.appPeersManager.getInputPeerById(peerId),
              onUploadPromise: onThumbnailUploadDeferred
          });
      }
      const inputFile = await uploadPromise;
      inputFile.name = apiFileName;
      const inputMedia = buildUploadedInputMedia({
          attachType,
          inputFile,
          fileType,
          actionName,
          attributes,
          spoiler
      });
      await attachUploadedMediaThumb(inputMedia, thumbUploadPromise, this.log);
      return inputMedia;
  }

  runTempUpdateForMessageEdit(message) {
      var _a;
      if((_a = message.pFlags) === null || _a === void 0 ? void 0 : _a.is_scheduled) {
          this.onUpdateNewScheduledMessage({
              _: 'updateNewScheduledMessage',
              message
          });
      }
      else {
          this.onUpdateEditMessage({
              _: 'updateEditMessage',
              message,
              pts: 0,
              pts_count: 0
          });
      }
  }

  invokeEditMessageMedia({message, inputMedia, entities, scheduleDate, invertMedia}) {
      const sendEntities = this.getInputEntities(entities);
      const schedule_date = scheduleDate || (message.pFlags.is_scheduled ? message.date : undefined);
      return this.apiManager.invokeApi('messages.editMessage', {
          peer: this.appPeersManager.getInputPeerById(message.peerId),
          id: message.id,
          message: message.message,
          entities: sendEntities,
          media: inputMedia,
          schedule_date,
          invert_media: invertMedia
      }).then((updates) => {
          this.apiUpdatesManager.processUpdateMessage(updates);
      }, (error) => {
          this.log.error('editMessage error:', error);
          this.revertMessageEdit(message.mid);
          handleMessageEditError(error);
      }).finally(() => {
          this.pendingEditingMessages.delete(message.mid);
      });
  }

  revertMessageEdit(mid) {
      const pending = this.pendingEditingMessages.get(mid);
      if(!pending)
          return;
      pending.canceled = true;
      const pendingMessage = this.getMessageByPeer(pending.originalMessage.peerId, mid);
      if((pendingMessage === null || pendingMessage === void 0 ? void 0 : pendingMessage._) === 'message') {
          this.releaseTemporaryMediaCache(pendingMessage.media);
      }
      this.runTempUpdateForMessageEdit(pending.originalMessage);
      this.pendingEditingMessages.delete(mid);
  }

  async getFirstMessageToEdit({peerId, threadId, forReply, mid, up}) {
      const historyStorage = this.getHistoryStorage(peerId, threadId);
      const slice = historyStorage.history.slice;
      if(!slice.isEnd(SliceEnd.Bottom)) {
          return;
      }
      let mids = [...slice.slice()];
      if(mid) {
          const index = mids.indexOf(mid);
          if(index === -1) {
              return;
          }
          if(up) {
              mids = mids.slice(index + 1);
          }
          else {
              mids = mids.slice(0, index).reverse();
          }
          forEachReverse(mids, (mid, idx) => {
              const message = this.getMessageByPeer(peerId, mid);
              if(this.getGroupsFirstMessage(message) !== message) {
                  mids.splice(idx, 1);
              }
          });
      }
      if(!mids.length) {
          return;
      }
      let goodMessage;
      const myPeerId = this.appPeersManager.peerId;
      for(const mid of mids) {
          const message = this.getMessageByPeer(peerId, mid);
          const good = forReply ?
              !message.pFlags.is_outgoing :
              (myPeerId === peerId ? message.fromId === myPeerId : message.pFlags.out);
          if(good) {
              if(forReply || (await this.canEditMessage(message, 'text'))) {
                  goodMessage = this.getGroupsFirstMessage(message);
                  break;
              }
              // * this check will allow editing only last message
              // break;
          }
      }
      return goodMessage;
  }

  canMessageBeEdited(message, kind) {
      var _a, _b;
      if(((_a = message === null || message === void 0 ? void 0 : message.pFlags) === null || _a === void 0 ? void 0 : _a.is_outgoing) &&
          !this.hasOfflineOutboxPendingSend?.(message.peerId, message.mid)) {
          return false;
      }
      const goodMedias = [
          'messageMediaPhoto',
          'messageMediaDocument',
          'messageMediaWebPage',
          'messageMediaToDo'
      ];
      if(kind === 'poll') {
          goodMedias.push('messageMediaPoll');
      }
      if(!message ||
          message._ !== 'message' ||
          message.fwd_from ||
          message.via_bot_id ||
          message.media && goodMedias.indexOf(message.media._) === -1 ||
          message.fromId && this.appUsersManager.isBot(message.fromId)) {
          return false;
      }
      if(((_b = message.media) === null || _b === void 0 ? void 0 : _b._) === 'messageMediaDocument' &&
          (!message.media.document || message.media.document.sticker || message.media.document.type === 'round')) {
          return false;
      }
      return true;
  }

  async canEditMessage(message, kind = 'text') {
      var _a, _b;
      if(this.isEphemeralMessage(message)) {
          return false;
      }
      if(!message || !this.canMessageBeEdited(message, kind)) {
          return false;
      }
      // * second rule for saved messages, because there is no 'out' flag
      if( /* message.pFlags.out ||  */this.getMessagePeer(message) === this.appUsersManager.getSelf().id) {
          return true;
      }
      const {peerId} = message;
      const canEditMessageInPeer = this.appPeersManager.isBroadcast(peerId) ?
          this.appChatsManager.hasRights(peerId.toChatId(), 'edit_messages') :
          (peerId.isAnyChat() && kind === 'text' ?
              !((_a = this.getMigration(message.peerId)) === null || _a === void 0 ? void 0 : _a.next) && (this.appChatsManager.hasRights(peerId.toChatId(), 'send_plain') || this.appChatsManager.hasRights(peerId.toChatId(), 'send_media')) :
              true) && message.pFlags.out;
      const cannotManageDirectMessages = this.appPeersManager.isMonoforum(message.peerId) && !this.appPeersManager.canManageDirectMessages(message.peerId);
      if(!canEditMessageInPeer || ((message.peer_id._ !== 'peerChannel' || cannotManageDirectMessages) &&
          message.date < (tsNow(true) - ((await getOfflineSafeConfig(this.apiManager, this.appStateManager)).edit_time_limit || 172800)) &&
          ((_b = message.media) === null || _b === void 0 ? void 0 : _b._) !== 'messageMediaPoll')) {
          return false;
      }
      return true;
  }

  handleEditedMessage(oldMessage, newMessage, storage) {
      var _a;
      if(oldMessage._ === 'message') {
          if((_a = oldMessage.media) === null || _a === void 0 ? void 0 : _a.webpage) {
              const messageKey = this.appWebPagesManager.getMessageKeyForPendingWebPage(oldMessage.peerId, oldMessage.mid, !!oldMessage.pFlags.is_scheduled);
              this.appWebPagesManager.deleteWebPageFromPending(oldMessage.media.webpage, messageKey);
          }
          const groupedId = oldMessage.grouped_id;
          if(groupedId) {
              this.dispatchGroupedEdit(groupedId, storage, []);
          }
          const isTranslated = this.appTranslationsManager.hasTriedToTranslateMessage(oldMessage.peerId, oldMessage.mid);
          if(isTranslated && (oldMessage.message !== newMessage.message ||
              !deepEqual(oldMessage.entities, newMessage.entities))) {
              this.appTranslationsManager.resetMessageTranslations(oldMessage.peerId, oldMessage.mid);
          }
          if(oldMessage.summary_from_language) {
              this.appTranslationsManager.clearSummaries(oldMessage.peerId, oldMessage.mid);
          }
      }
  }

  dispatchGroupedEdit(groupedId, storage, deletedMids) {
      const mids = this.getMidsByGroupedId(groupedId);
      const messages = mids.map((mid) => this.getMessageFromStorage(storage, mid));
      this.rootScope.dispatchEvent('grouped_edit', {
          peerId: messages[0].peerId,
          groupedId,
          deletedMids: deletedMids || [],
          messages
      });
  }

  updatePhoto(newPhoto, photoId) {
      const photo = this.appPhotosManager.getPhoto(photoId);
      if(!photo) {
          return;
      }
      const newPhotoSize = newPhoto.sizes[newPhoto.sizes.length - 1];
      this.thumbsStorage.moveCacheContext(photo, newPhoto, THUMB_TYPE_FULL, newPhotoSize.type);
      // const photoSize = newPhoto.sizes[newPhoto.sizes.length - 1] as PhotoSize.photoSize;
      // const downloadOptions = getPhotoDownloadOptions(newPhoto, photoSize);
      // const fileName = getFileNameByLocation(downloadOptions.location);
      // this.appDownloadManager.fakeDownload(fileName, oldCacheContext.url);
  }

  updateDocument(newDoc, docId) {
      const oldDoc = this.appDocsManager.getDoc(docId);
      if(!oldDoc) {
          return;
      }
      const oldCacheContext = this.thumbsStorage.getCacheContext(oldDoc);
      let movedCacheContext = false;
      if(
      /* doc._ !== 'documentEmpty' &&  */
      oldDoc.type &&
          oldDoc.type !== 'sticker' &&
          oldDoc.mime_type !== 'image/gif' &&
          oldCacheContext.url) {
          this.thumbsStorage.moveCacheContext(oldDoc, newDoc);
          movedCacheContext = true;
          // const fileName = getDocumentInputFileName(newDoc);
          // this.appDownloadManager.fakeDownload(fileName, oldCacheContext.url);
      }
      if(!movedCacheContext) {
          this.thumbsStorage.deleteCacheContext(oldDoc);
      }
      // The optimistic video poster is keyed only by the temporary document.
      // Once the server document replaces it, no renderer can ask for this
      // `local-thumb` key anymore, so release its shared owner instead of
      // retaining the Blob until the general LRU eventually evicts it.
      this.thumbsStorage.deleteCacheContext(oldDoc, 'local-thumb');
  }

  getUploadPromise(uploadFileName) {
      return this.uploadFilePromises[uploadFileName];
  }

  releaseTemporaryMediaCache(media) {
      var _a, _b, _c;
      if(!media) {
          return;
      }
      if(media._ === 'messageMediaPhoto' && ((_a = media.photo) === null || _a === void 0 ? void 0 : _a._) === 'photo' && !media.photo.file_reference) {
          this.thumbsStorage.deleteCacheContext(media.photo);
          return;
      }
      if(media._ === 'messageMediaDocument' && ((_b = media.document) === null || _b === void 0 ? void 0 : _b._) === 'document' && !media.document.file_reference) {
          this.thumbsStorage.deleteCacheContext(media.document);
          this.thumbsStorage.deleteCacheContext(media.document, 'local-thumb');
          return;
      }
      if(media._ === 'messageMediaPaidMedia') {
          media.extended_media.forEach((extendedMedia) => {
              if(extendedMedia._ === 'messageExtendedMedia') {
                  this.releaseTemporaryMediaCache(extendedMedia.media);
              }
          });
          return;
      }
      if(media._ === 'messageMediaPoll') {
          this.releaseTemporaryMediaCache(media.attached_media);
          this.releaseTemporaryMediaCache((_c = media.results) === null || _c === void 0 ? void 0 : _c.solution_media);
          media.poll.answers.forEach((answer) => {
              if(answer._ === 'pollAnswer') {
                  this.releaseTemporaryMediaCache(answer.media);
              }
          });
      }
  }

  handleReleasingMessage(message, storage, preserveMedia = false) {
      const media = message.media;
      if(media) {
          const c = media.webpage || media;
          const smth = c.photo || c.document;
          if(smth === null || smth === void 0 ? void 0 : smth.file_reference) {
              this.referencesStorage.deleteContext(smth.file_reference, {type: 'message', peerId: message.peerId, messageId: message.mid});
          }
          if(!preserveMedia) {
              this.releaseTemporaryMediaCache(media);
          }
          if('webpage' in media && media.webpage) {
              const isScheduled = this.getScheduledMessagesStorage(message.peerId) === storage;
              const messageKey = this.appWebPagesManager.getMessageKeyForPendingWebPage(message.peerId, message.mid, isScheduled);
              this.appWebPagesManager.deleteWebPageFromPending(media.webpage, messageKey);
          }
          if(media.poll) {
              this.appPollsManager.updatePollToMessage(message, false);
          }
      }
      if(message.summary_from_language) {
          this.appTranslationsManager.clearSummaries(message.peerId, message.mid);
      }
  }
}
