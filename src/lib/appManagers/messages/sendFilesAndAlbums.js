import deferredPromise from '@helpers/cancellablePromise';
import {THUMB_TYPE_FULL} from '@appManagers/constants';
import getPhotoMediaInput from '@appManagers/utils/photos/getPhotoMediaInput';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import {getEnvironment} from '@environment/utils';
import defineNotNumerableProperties from '@helpers/object/defineNotNumerableProperties';
import getDocumentMediaInput from '@appManagers/utils/docs/getDocumentMediaInput';
import getFileNameForUpload from '@helpers/getFileNameForUpload';
import noop from '@helpers/noop';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import getPhotoInput from '@appManagers/utils/photos/getPhotoInput';
import pickKeys from '@helpers/object/pickKeys';
import {
  DO_NOT_SEND_MESSAGES,
  attachUploadedMediaThumb,
  buildUploadedInputMedia,
  resolveSendEphemeralContext,
  sendRefusal
} from '@appManagers/messages/shared';
import makeError from '@helpers/makeError';
import {sanitizeOutboxValue} from '@/ugram/storage/offlineOutbox';

const SERIALIZABLE_FILE_OPTIONS = [
  'peerId', 'threadId', 'replyTo', 'replyToMsgId', 'replyToPeerId', 'replyToStoryId',
  'replyToMonoforumPeerId', 'replyToQuote', 'scheduleDate', 'scheduleRepeatPeriod',
  'silent', 'sendAsPeerId', 'clearDraft', 'invertMedia', 'effect', 'updateStickersetOrder',
  'spoiler', 'stars', 'isMedia', 'isVoiceMessage', 'isRoundMessage', 'isAnimated',
  'noSound', 'width', 'height', 'duration', 'waveform', 'audioTitle', 'audioPerformer',
  'background', 'confirmedPaymentResult'
];

export class MessagesSendFilesAndAlbumsMixin {
  async sendFile(options) {
      var _a, _b, _c;
      if(options.stars && options.isAnimated) {
          // * paid media can only contain photos and plain videos, the server rejects
          // * animated documents with EXTENDED_MEDIA_TYPE_INVALID — send the GIF as a silent video
          options = Object.assign(Object.assign({}, options), {isAnimated: false});
      }
      let file = options.file;
      let {peerId} = options;
      peerId = this.appPeersManager.getPeerMigratedTo(peerId) || peerId;
      options.peerId = peerId;
      const ephemeralContext = resolveSendEphemeralContext(this, peerId, options, options.caption || '');
      await this.checkSendOptions(options);
      if(ephemeralContext && (!('receiverId' in ephemeralContext) || options.scheduleDate)) {
          return;
      }
      const activeEphemeralContext = ephemeralContext && 'receiverId' in ephemeralContext ?
          ephemeralContext :
          undefined;
      if(activeEphemeralContext) {
          options = Object.assign(Object.assign({}, options), {stars: undefined, confirmedPaymentResult: undefined});
      }
      const isDocument = !(file instanceof File) && !(file instanceof Blob);
      if(isDocument) {
          file = this.appDocsManager.getDoc(file.id) || file;
      }
      const hadMessageBefore = !!options.groupedMessage;
      const message = options.groupedMessage || this.generateOutgoingMessage(peerId, options);
      let caption = options.caption || '';
      let entities = options.entities || [];
      if(caption) {
          [caption, entities] = parseMarkdown(caption, entities);
      }
      const mediaTempId = options.useTempMediaId ? this.mediaTempId++ : message.id;
      const documentAndMeta = this.makeDocumentAndMetaForSendingFile(Object.assign({mediaTempId,
          isDocument,
          file,
          entities}, pickKeys(options, [
          'strippedBytes',
          'useTempMediaId',
          'isVoiceMessage',
          'width',
          'height',
          'objectURL',
          'objectURLBlob',
          'waveform',
          'duration',
          'isMedia',
          'isRoundMessage',
          'noSound',
          'thumb',
          'isAnimated',
          'audioTitle',
          'audioPerformer'
      ])));
      const {document, apiFileName, actionName, photo, fileType, mediaUnread, attributes} = documentAndMeta;
      const {attachType} = documentAndMeta;
      if(message && mediaUnread) {
          message.pFlags.media_unread = true;
      }
      this.log('sendFile', file, fileType);
      this.log('sendFile', attachType, apiFileName, file.type, options);
      const sentDeferred = deferredPromise();
      const media = {
          _: photo && !isDocument ? 'messageMediaPhoto' : 'messageMediaDocument',
          pFlags: Object.assign({}, (options.spoiler ? {spoiler: true} : {})),
          photo,
          document: isDocument ? file : document
      };
      if(!isDocument) {
          defineNotNumerableProperties(media, ['promise']);
          media.promise = sentDeferred;
      }
      const sendEntities = this.getInputEntities(entities);
      const uploadingFileName = !isDocument ? getFileNameForUpload(file) : undefined;
      if(uploadingFileName) {
          this.uploadFilePromises[uploadingFileName] = sentDeferred;
      }
      if(!hadMessageBefore) {
          if(options.invertMedia) {
              message.pFlags.invert_media = true;
          }
          message.entities = entities;
          message.message = caption;
          message.media = media;
          message.uploadingFileName = uploadingFileName ? [uploadingFileName] : undefined;
          if(options.stars && !options.isGroupedItem) {
              message.media = this.generateOutgoingPaidMedia([message], options.stars);
          }
      }
      const toggleError = (error, repayRequest) => {
          if(activeEphemeralContext) {
              if(error) {
                  this.log.error('ephemeral media send error:', error);
              }
              return;
          }
          this.onMessagesSendError([message], error, repayRequest);
          this.rootScope.dispatchEvent('messages_pending');
      };
      let uploaded = false, uploadPromise;
      const upload = () => {
          if(isDocument) {
              let inputMedia = {
                  _: 'inputMediaDocument',
                  id: getDocumentInput(file),
                  pFlags: pickKeys(media.pFlags, ['spoiler'])
              };
              if(options.stars && !options.isGroupedItem) {
                  inputMedia = {
                      _: 'inputMediaPaidMedia',
                      extended_media: [inputMedia],
                      stars_amount: '' + options.stars
                  };
              }
              sentDeferred.resolve(inputMedia);
          }
          else if(file instanceof File || file instanceof Blob) {
              const load = () => {
                  var _a;
                  if(!uploaded || (message === null || message === void 0 ? void 0 : message.error)) {
                      uploaded = false;
                      uploadPromise = this.apiFileManager.upload({file, fileName: uploadingFileName});
                      uploadPromise.catch((err) => {
                          if(uploaded) {
                              return;
                          }
                          this.log('cancelling upload', media);
                          message && this.cancelPendingMessage(message.random_id);
                          this.setTyping(peerId, {_: 'sendMessageCancelAction'}, undefined, options.threadId);
                          sentDeferred.reject(err);
                      });
                      uploadPromise.addNotifyListener((progress) => {
                          /* if(DEBUG) {
                            this.log('upload progress', progress);
                          } */
                          const percents = Math.max(1, Math.floor(100 * progress.done / progress.total));
                          if(actionName) {
                              this.setTyping(peerId, {_: actionName, progress: percents | 0}, undefined, options.threadId);
                          }
                          sentDeferred.notifyAll(progress);
                      });
                      sentDeferred.notifyAll({done: 0, total: file.size});
                  }
                  let thumbUploadPromise;
                  if(this.canUploadThumb(attachType) && ((_a = options.thumb) === null || _a === void 0 ? void 0 : _a.blob)) {
                      thumbUploadPromise = this.uploadThumbAndCover({
                          blob: options.thumb.blob,
                          isCover: !!options.thumb.isCover,
                          peer: this.appPeersManager.getInputPeerById(peerId)
                      });
                  }
                  uploadPromise && uploadPromise.then(async(inputFile) => {
                      /* if(DEBUG) {
                        this.log('appMessagesManager: sendFile uploaded:', inputFile);
                      } */
                      inputFile.name = apiFileName;
                      uploaded = true;
                      const inputMedia = buildUploadedInputMedia({
                          attachType,
                          inputFile,
                          fileType,
                          actionName,
                          attributes,
                          spoiler: options.spoiler,
                          stars: options.stars,
                          isGroupedItem: options.isGroupedItem
                      });
                      await attachUploadedMediaThumb(inputMedia, thumbUploadPromise, this.log);
                      sentDeferred.resolve(inputMedia);
                  }, (error) => {
                      if(activeEphemeralContext) {
                          this.registerEphemeralRetry(peerId, {
                              type: 'file',
                              options
                          });
                      }
                      toggleError(error);
                  });
                  return sentDeferred;
              };
              if(options.isGroupedItem) {
                  load();
              }
              else {
                  this.sendSmthLazyLoadQueue.push({
                      load
                  });
              }
          }
          return sentDeferred;
      };
      if(this.isOffline() && !options.isGroupedItem && !activeEphemeralContext && !hadMessageBefore) {
          const outbox = this.getOfflineOutbox();
          const attachmentKeys = [];
          let fileMeta;
          let thumbMeta;
          if(!isDocument && (file instanceof File || file instanceof Blob)) {
              const fileKey = `outbox_${message.random_id}_file`;
              await outbox.attachments.save(fileKey, file);
              attachmentKeys.push(fileKey);
              fileMeta = {key: fileKey, name: file instanceof File ? file.name : apiFileName, type: file.type || fileType, size: file.size};
          }
          if(this.canUploadThumb(attachType) && options.thumb?.blob) {
              const thumbKey = `outbox_${message.random_id}_thumb`;
              await outbox.attachments.save(thumbKey, options.thumb.blob);
              attachmentKeys.push(thumbKey);
              thumbMeta = {key: thumbKey, size: options.thumb.size, isCover: !!options.thumb.isCover};
          }
          message.send = () => {
              message.promise.resolve();
              return sentDeferred;
          };
          this.beforeMessageSending(message, {
              isGroupedItem: false,
              isScheduled: !!options.scheduleDate || undefined,
              threadId: options.threadId,
              clearDraft: options.clearDraft,
              processAfter: options.processAfter,
              noOutgoingMessage: false
          });
          const outboxItem = await outbox.enqueue({
              kind: 'send_file',
              peerId,
              threadId: options.threadId,
              randomId: message.random_id,
              tempMid: message.id,
              attachmentKeys,
              payload: {
                  peerId, randomId: message.random_id, tempMid: message.id,
                  caption, entities, sendEntities, isDocument,
                  documentInput: isDocument ? getDocumentInput(file) : undefined,
                  fileMeta, thumbMeta, attachType, apiFileName, actionName, fileType, attributes,
                  mediaFlags: pickKeys(media.pFlags, ['spoiler']),
                  isScheduled: !!options.scheduleDate,
                  options: pickKeys(options, SERIALIZABLE_FILE_OPTIONS),
                  messageSnapshot: sanitizeOutboxValue(message)
              }
          });
          message.offlineOutboxId = outboxItem.id;
          message.promise.resolve();
          const ret = {message, media, uploadingFileName};
          defineNotNumerableProperties(ret, ['promise', 'send']);
          ret.promise = Promise.resolve();
          ret.send = message.send;
          return ret;
      }
      if(!hadMessageBefore && !((_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo)) {
          message.send = upload;
      }
      if(!hadMessageBefore)
          this.beforeMessageSending(message, {
              isGroupedItem: options.isGroupedItem,
              isScheduled: !!options.scheduleDate || undefined,
              threadId: options.threadId,
              clearDraft: options.clearDraft,
              processAfter: options.processAfter,
              noOutgoingMessage: !!activeEphemeralContext
          });
      if(!options.isGroupedItem) {
          const paidStars = ((_b = options.confirmedPaymentResult) === null || _b === void 0 ? void 0 : _b.starsAmount) || undefined;
          const invokeSend = (inputMedia) => {
              if(activeEphemeralContext) {
                  return this.sendEphemeralMessage({
                      peerId,
                      receiverId: activeEphemeralContext.receiverId,
                      message: caption,
                      entities: sendEntities,
                      media: inputMedia,
                      reply_to: activeEphemeralContext.replyTo || options.replyTo,
                      randomId: message.random_id
                  }).then(noop);
              }
              return this.apiManager.invokeApi('messages.sendMedia', this.buildSendMediaParams({
                  peerId, inputMedia, caption, randomId: message.random_id, sendEntities, paidStars, suggestedPost: message.suggested_post, options
              })).then((updates) => {
                  var _a;
                  this.apiUpdatesManager.processUpdateMessage(updates);
                  this.apiUpdatesManager.processPaidMessageUpdate({
                      paidStars,
                      wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
                  });
              });
          };
          const send = () => {
              const messagePromise = message.promise;
              sentDeferred.then((inputMedia) => {
                  messagePromise.resolve();
                  this.setTyping(peerId, {_: 'sendMessageCancelAction'}, undefined, options.threadId);
                  const executeSend = () => {
                      if(inputMedia._ === 'inputMediaDocument') {
                          return this.apiFileManager.invokeApiWithReference({
                              context: inputMedia.id,
                              callback: () => invokeSend(inputMedia)
                          });
                      }
                      return invokeSend(inputMedia);
                  };
                  const promise = activeEphemeralContext ?
                      executeSend() :
                      this.enqueueSlowModeSend({
                          peerId,
                          messages: [message],
                          scheduleDate: options.scheduleDate,
                          execute: executeSend
                      });
                  return promise.catch((error) => {
                      var _a;
                      if(activeEphemeralContext) {
                          toggleError(error);
                          return;
                      }
                      if(attachType === 'photo' &&
                          (error.type === 'PHOTO_INVALID_DIMENSIONS' ||
                              error.type === 'PHOTO_SAVE_FILE_INVALID')) {
                          // The server rejected the photo (e.g. oversized after editing). The
                          // photo->document auto-fallback that used to live here never actually
                          // re-sent — by this point the upload deferred is already settled and
                          // send() isn't re-invoked — so the message was left silently stuck
                          // with no error. Surface the error on the bubble instead.
                          error.handled = true;
                          toggleError(error);
                          return;
                      }
                      const repayRequest = this.repayRequestHandler.tryRegisterRequest({
                          error,
                          messageCount: 1,
                          paidStars,
                          repayCallback: (override) => {
                              this.cancelPendingMessage(message.random_id, true);
                              return this.sendFile(Object.assign(Object.assign({}, options), override)).finally(() => {
                                  this.releaseTemporaryMediaCache(message.media);
                              });
                          },
                          wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
                      });
                      toggleError(error, repayRequest);
                  });
              }, (error) => messagePromise.resolve(sendRefusal(error)));
          };
          if((_c = options.confirmedPaymentResult) === null || _c === void 0 ? void 0 : _c.canUndo) {
              upload();
              this.paidMessagesQueue.add(peerId, {
                  send,
                  cancel: () => {
                      var _a;
                      this.cancelPendingMessage(message.random_id);
                      (_a = message.promise) === null || _a === void 0 ? void 0 : _a.resolve();
                  }
              });
          }
          else {
              send();
          }
      }
      const ret = {
          message,
          media,
          uploadingFileName
      };
      defineNotNumerableProperties(ret, ['promise', 'send']);
      ret.promise = sentDeferred;
      ret.send = upload;
      return ret;
  }

  makeDocumentAndMetaForSendingFile(args) {
      const {file, isDocument, mediaTempId} = args;
      let attachType, apiFileName;
      let mediaUnread;
      const fileType = file.mime_type || file.type;
      const fileName = file instanceof File ? file.name : '';
      const attributes = [];
      const isPhoto = getEnvironment().IMAGE_MIME_TYPES_SUPPORTED.has(fileType);
      const strippedPhotoSize = args.strippedBytes && {
          _: 'photoStrippedSize',
          bytes: args.strippedBytes,
          type: 'i'
      };
      let photo, document;
      let actionName;
      if(isDocument) { // maybe it's a sticker or gif
          attachType = 'document';
          apiFileName = '';
      }
      else if(fileType.indexOf('audio/') === 0 || ['video/ogg'].indexOf(fileType) >= 0) {
          attachType = 'audio';
          apiFileName = 'audio.' + (fileType.split('/')[1] === 'ogg' ? 'ogg' : 'mp3');
          actionName = 'sendMessageUploadAudioAction';
          if(args.isVoiceMessage) {
              attachType = 'voice';
              mediaUnread = true;
          }
          const attribute = {
              _: 'documentAttributeAudio',
              pFlags: {
                  voice: args.isVoiceMessage || undefined
              },
              waveform: args.waveform,
              duration: args.duration || undefined
          };
          if(!args.isVoiceMessage) {
              attribute.title = args.audioTitle;
              attribute.performer = args.audioPerformer;
          }
          attributes.push(attribute);
      }
      else if(!args.isMedia) {
          attachType = 'document';
          apiFileName = 'document.' + fileType.split('/')[1];
          actionName = 'sendMessageUploadDocumentAction';
      }
      else if(isPhoto) {
          attachType = 'photo';
          apiFileName = 'photo.' + fileType.split('/')[1];
          actionName = 'sendMessageUploadPhotoAction';
          const photoSize = {
              _: 'photoSize',
              w: args.width,
              h: args.height,
              type: THUMB_TYPE_FULL,
              location: null,
              size: file.size
          };
          photo = {
              _: 'photo',
              id: mediaTempId,
              sizes: [photoSize],
              w: args.width,
              h: args.height
          };
          if(strippedPhotoSize) {
              photo.sizes.unshift(strippedPhotoSize);
          }
          this.thumbsStorage.setCacheContextBlob(photo, photoSize.type, file, file.size, undefined, true);
          photo = this.appPhotosManager.savePhoto(photo);
      }
      else if(getEnvironment().VIDEO_MIME_TYPES_SUPPORTED.has(fileType)) {
          attachType = 'video';
          apiFileName = 'video.mp4';
          actionName = 'sendMessageUploadVideoAction';
          const videoAttribute = {
              _: 'documentAttributeVideo',
              pFlags: {
                  round_message: args.isRoundMessage || undefined,
                  supports_streaming: true
              },
              duration: args.duration,
              w: args.width,
              h: args.height
          };
          attributes.push(videoAttribute);
          // * must follow after video attribute
          if(args.isAnimated) {
              attributes.push({
                  _: 'documentAttributeAnimated'
              });
          }
      }
      else {
          attachType = 'document';
          apiFileName = 'document.' + fileType.split('/')[1];
          actionName = 'sendMessageUploadDocumentAction';
      }
      attributes.push({_: 'documentAttributeFilename', file_name: fileName || apiFileName});
      if(['document', 'video', 'audio', 'voice'].includes(attachType) &&
          !isDocument) {
          const thumbs = [];
          document = {
              _: 'document',
              id: mediaTempId,
              duration: args.duration,
              attributes,
              w: args.width,
              h: args.height,
              thumbs,
              mime_type: fileType,
              size: file.size
          };
          const objectURLBlob = args.objectURLBlob || (args.objectURL && file);
          if(objectURLBlob) {
              this.thumbsStorage.setCacheContextBlob(document, undefined, objectURLBlob, objectURLBlob.size, undefined, true);
          }
          let thumb;
          if(isPhoto) {
              attributes.push({
                  _: 'documentAttributeImageSize',
                  w: args.width,
                  h: args.height
              });
              thumb = {
                  _: 'photoSize',
                  w: args.width,
                  h: args.height,
                  type: THUMB_TYPE_FULL,
                  size: file.size
              };
          }
          else if(this.canUploadThumb(attachType)) {
              if(args.thumb) {
                  thumb = {
                      _: 'photoSize',
                      w: args.thumb.size.width,
                      h: args.thumb.size.height,
                      type: 'local-thumb',
                      size: args.thumb.blob.size
                  };
                  this.thumbsStorage.setCacheContextBlob(document, thumb.type, args.thumb.blob, thumb.size, undefined, true);
              }
          }
          if(thumb) {
              thumbs.push(thumb);
          }
          if(strippedPhotoSize) {
              thumbs.unshift(strippedPhotoSize);
          }
          /* if(thumbs.length) {
            const thumb = thumbs[0] as PhotoSize.photoSize;
            const docThumb = appPhotosManager.getDocumentCachedThumb(document.id);
            docThumb.downloaded = thumb.size;
            docThumb.url = thumb.url;
          } */
          document = this.appDocsManager.saveDoc(document);
      }
      return {
          document,
          apiFileName,
          actionName,
          attachType,
          photo,
          fileType,
          mediaUnread,
          attributes
      };
  }

  canUploadThumb(attachType) {
      return attachType === 'video' || attachType === 'audio';
  }

  async uploadThumbAndCover({blob, isCover, peer, onUploadPromise}) {
      const promise = this.apiFileManager.upload({file: blob});
      onUploadPromise === null || onUploadPromise === void 0 ? void 0 : onUploadPromise(promise);
      const file = await promise;
      if(!isCover)
          return {file};
      try {
          const coverPhoto = await this.uploadVideoCover({file, peer});
          return {file, coverPhoto};
      }
      catch(err) {
          this.log.error('uploadVideoCover error:', err);
      }
      return {file};
  }

  async uploadVideoCover({file, peer}) {
      const media = {
          _: 'inputMediaUploadedPhoto',
          file,
          pFlags: {}
      };
      const messageMedia = await this.apiManager.invokeApi('messages.uploadMedia', {peer, media});
      if(messageMedia._ !== 'messageMediaPhoto')
          throw new Error('Uploaded video cover is not a photo');
      const photo = this.appPhotosManager.savePhoto(messageMedia.photo);
      return getPhotoInput(photo);
  }

  async sendGrouped(options) {
      let {peerId} = options;
      peerId = this.appPeersManager.getPeerMigratedTo(peerId) || peerId;
      options.peerId = peerId;
      const ephemeralContext = resolveSendEphemeralContext(this, peerId, options, options.caption || '');
      await this.checkSendOptions(options);
      if(ephemeralContext && (!('receiverId' in ephemeralContext) || options.scheduleDate)) {
          return;
      }
      const activeEphemeralContext = ephemeralContext && 'receiverId' in ephemeralContext ?
          ephemeralContext :
          undefined;
      if(activeEphemeralContext) {
          options = Object.assign(Object.assign({}, options), {stars: undefined, confirmedPaymentResult: undefined});
      }
      if(!options.sendFileDetails.length) {
          return;
      }
      if(activeEphemeralContext) {
          if(options.sendFileDetails.length > 1 && !activeEphemeralContext.replyTo) {
              return;
          }
          return this.sendFile(Object.assign(Object.assign({}, options), options.sendFileDetails[0]));
      }
      if(options.sendFileDetails.length === 1) {
          return this.sendFile(Object.assign(Object.assign({}, options), options.sendFileDetails[0]));
      }
      if(this.isOffline() && !activeEphemeralContext) {
          const sentResults = [];
          for(let idx = 0; idx < options.sendFileDetails.length; ++idx) {
              const details = options.sendFileDetails[idx];
              const singleOpts = Object.assign({}, options, details, {
                  caption: idx === 0 ? options.caption : '',
                  entities: idx === 0 ? options.entities : [],
                  clearDraft: idx === 0 ? options.clearDraft : false
              });
              delete singleOpts.sendFileDetails;
              sentResults.push(await this.sendFile(singleOpts));
          }
          return sentResults;
      }
      let caption = options.caption || '';
      let entities = options.entities || [];
      if(caption) {
          [caption, entities] = parseMarkdown(caption, entities);
      }
      let sendEntities = this.getInputEntities(entities);
      const log = this.log.bindPrefix('sendGrouped');
      log(options);
      const groupId = options.stars ? undefined : '' + ++this.groupedTempId;
      const callbacks = [];
      const processAfter = (cb) => {
          callbacks.push(cb);
      };
      let firstMessage;
      const isSingleMessageForAlbum = !!options.stars;
      const preserveMediaTempId = this.mediaTempId;
      const _results = options.sendFileDetails.map(async(details, idx) => {
          var _a;
          const o = Object.assign({peerId, isGroupedItem: true, isMedia: options.isMedia, scheduleDate: options.scheduleDate, silent: options.silent, replyToMsgId: options.replyToMsgId, replyTo: options.replyTo, replyToStoryId: options.replyToStoryId, replyToQuote: options.replyToQuote, threadId: options.threadId, sendAsPeerId: options.sendAsPeerId, useTempMediaId: isSingleMessageForAlbum, groupedMessage: isSingleMessageForAlbum && firstMessage, groupId, stars: options.stars, processAfter}, details);
          if(idx === 0) {
              o.caption = caption;
              o.entities = entities;
              o.effect = options.effect;
          }
          const result = await this.sendFile(o);
          if(idx === 0) {
              firstMessage = result.message;
              firstMessage.paid_message_stars = (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.starsAmount;
          }
          return result;
      });
      const results = await Promise.all(_results);
      if(options.stars) {
          const message = results[0].message;
          message.media = this.generateOutgoingPaidMedia(results, options.stars);
          this.mediaTempMap[message.id] = preserveMediaTempId;
          message.uploadingFileName = results.map(({uploadingFileName}) => uploadingFileName);
      }
      if(options.clearDraft) {
          callbacks.push(() => {
              this.appDraftsManager.clearDraft({peerId, threadId: options.threadId, monoforumThreadId: options.replyToMonoforumPeerId});
          });
      }
      callbacks.forEach((callback) => {
          callback();
      });
      // * test pending
      if(DO_NOT_SEND_MESSAGES) {
          return;
      }
      const toggleError = (message, error, repayRequest) => {
          if(message.error === error) {
              return;
          }
          if(activeEphemeralContext) {
              if(error) {
                  log.error('ephemeral media send error:', error);
              }
              return;
          }
          this.onMessagesSendError([message], error, repayRequest);
          this.rootScope.dispatchEvent('messages_pending');
      };
      const inputPeer = this.appPeersManager.getInputPeerById(peerId);
      const invoke = (multiMedia) => {
          this.setTyping(peerId, {_: 'sendMessageCancelAction'}, undefined, options.threadId);
          const deferred = deferredPromise();
          this.sendSmthLazyLoadQueue.push({
              load: () => {
                  var _a;
                  const paidStars = ((_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.starsAmount) * multiMedia.length || undefined;
                  if(activeEphemeralContext) {
                      let promise = Promise.resolve();
                      for(const input of multiMedia) {
                          promise = promise.then(() => this.sendEphemeralMessage({
                              peerId,
                              receiverId: activeEphemeralContext.receiverId,
                              message: input.message,
                              entities: input.entities,
                              media: input.media,
                              reply_to: activeEphemeralContext.replyTo || options.replyTo,
                              randomId: input.random_id
                          }).then(noop));
                      }
                      return promise.then(() => {
                          deferred.resolve();
                      }, (error) => {
                          results.forEach(({message}) => toggleError(message, error));
                          deferred.resolve(sendRefusal(error));
                      });
                  }
                  return this.enqueueSlowModeSend({
                      peerId,
                      messages: results.map(({message}) => message),
                      scheduleDate: options.scheduleDate,
                      execute: () => this.apiManager.invokeApi(options.stars ? 'messages.sendMedia' : 'messages.sendMultiMedia', Object.assign({peer: inputPeer, reply_to: options.replyTo, schedule_date: options.scheduleDate, schedule_repeat_period: options.scheduleRepeatPeriod || undefined, silent: options.silent, clear_draft: options.clearDraft, send_as: options.sendAsPeerId ? this.appPeersManager.getInputPeerById(options.sendAsPeerId) : undefined, update_stickersets_order: options.updateStickersetOrder, invert_media: options.invertMedia, effect: options.effect, allow_paid_stars: paidStars}, (options.stars ? {
                          media: multiMedia[0].media,
                          message: multiMedia[0].message,
                          entities: multiMedia[0].entities,
                          random_id: multiMedia[0].random_id
                      } : {
                          multi_media: multiMedia
                      })))
                  }).then((updates) => {
                      var _a;
                      if(!updates) {
                          deferred.resolve();
                          return;
                      }
                      this.apiUpdatesManager.processUpdateMessage(updates);
                      this.apiUpdatesManager.processPaidMessageUpdate({
                          paidStars,
                          wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
                      });
                      deferred.resolve();
                  }, (error) => {
                      var _a;
                      const repayRequest = this.repayRequestHandler.tryRegisterRequest({
                          error,
                          paidStars,
                          messageCount: multiMedia.length,
                          repayCallback: (override) => {
                              results.forEach(({message}) => this.cancelPendingMessage(message.random_id, true));
                              return this.sendGrouped(Object.assign(Object.assign({}, options), override)).finally(() => {
                                  results.forEach(({message}) => this.releaseTemporaryMediaCache(message.media));
                              });
                          },
                          wereStarsReserved: (_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo
                      });
                      results.forEach(({message}) => toggleError(message, error, repayRequest));
                      deferred.resolve(sendRefusal(error));
                  });
              }
          });
          return deferred;
      };
      const promises = results.map(async({message, send}) => {
          let inputMedia;
          try {
              inputMedia = (await send());
          }
          catch(err) {
              const isUploadCanceled = err.type === 'UPLOAD_CANCELED';
              if(isUploadCanceled && !isSingleMessageForAlbum) {
                  return undefined;
              }
              if(!isUploadCanceled) {
                  log.error('upload item error:', err, message);
              }
              toggleError(message, err);
              throw err;
          }
          let messageMedia;
          try {
              messageMedia = await this.apiManager.invokeApi('messages.uploadMedia', {
                  peer: inputPeer,
                  media: inputMedia
              });
          }
          catch(err) {
              log.error('uploadMedia error:', err, message);
              toggleError(message, err);
              throw err;
          }
          const originalInputMedia = inputMedia;
          if(messageMedia._ === 'messageMediaPhoto') {
              const photo = this.appPhotosManager.savePhoto(messageMedia.photo);
              inputMedia = getPhotoMediaInput(photo);
          }
          else if(messageMedia._ === 'messageMediaDocument') {
              const doc = this.appDocsManager.saveDoc(messageMedia.document);
              inputMedia = getDocumentMediaInput(doc);
          }
          // copy original flags
          const copyProperties = [
              'pFlags',
              'ttl_seconds'
          ];
          copyProperties.forEach((property) => {
              var _a;
              // @ts-ignore
              inputMedia[property] = (_a = originalInputMedia[property]) !== null && _a !== void 0 ? _a : inputMedia[property];
          });
          const inputSingleMedia = {
              _: 'inputSingleMedia',
              media: inputMedia,
              random_id: message === null || message === void 0 ? void 0 : message.random_id,
              message: caption,
              entities: sendEntities
          };
          // * only 1 caption for all inputs
          if(caption) {
              caption = '';
              sendEntities = undefined;
          }
          return inputSingleMedia;
      });
      return Promise.all(promises).then((inputs) => {
          var _a;
          inputs = inputs.filter(Boolean);
          if(options.stars) {
              const spliced = inputs.splice(1, Infinity);
              inputs[0].media = {
                  _: 'inputMediaPaidMedia',
                  extended_media: [
                      inputs[0].media,
                      ...spliced.map(({media}) => media)
                  ],
                  stars_amount: '' + options.stars
              };
          }
          if((_a = options.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.canUndo) {
              this.paidMessagesQueue.add(peerId, {
                  send: () => void invoke(inputs),
                  cancel: () => results.forEach(({message}) => this.cancelPendingMessage(message.random_id))
              });
              return;
          }
          return invoke(inputs);
      }, sendRefusal);
  }

  buildSendMediaParams({peerId, inputMedia, caption, randomId, sendEntities, paidStars, suggestedPost, options}) {
      return {
          background: options.background,
          peer: this.appPeersManager.getInputPeerById(peerId),
          media: inputMedia,
          message: caption,
          random_id: randomId,
          reply_to: options.replyTo,
          schedule_date: options.scheduleDate,
          schedule_repeat_period: options.scheduleRepeatPeriod || undefined,
          silent: options.silent,
          entities: sendEntities,
          clear_draft: options.clearDraft,
          send_as: options.sendAsPeerId ? this.appPeersManager.getInputPeerById(options.sendAsPeerId) : undefined,
          update_stickersets_order: options.updateStickersetOrder,
          invert_media: options.invertMedia,
          effect: options.effect,
          allow_paid_stars: paidStars,
          suggested_post: suggestedPost
      };
  }

  async replayOfflineSendFile(item) {
      const outbox = this.getOfflineOutbox();
      const {
          peerId, randomId, tempMid, caption = '', sendEntities, isDocument, documentInput,
          fileMeta, thumbMeta, attachType, apiFileName, actionName, fileType, attributes,
          mediaFlags, options = {}, messageSnapshot
      } = item.payload;
      const storage = options.scheduleDate ? this.getScheduledMessagesStorage(peerId) : this.getHistoryMessagesStorage(peerId);
      const message = this.getMessageFromStorage(storage, tempMid) || Object.assign({}, messageSnapshot, {id: tempMid, mid: tempMid, peerId, random_id: randomId});
      let inputMedia;
      if(isDocument) {
          inputMedia = {_: 'inputMediaDocument', id: documentInput, pFlags: mediaFlags || {}};
          if(options.stars) {
              inputMedia = {_: 'inputMediaPaidMedia', extended_media: [inputMedia], stars_amount: '' + options.stars};
          }
      }
      else {
          const blob = fileMeta?.key ? await outbox.attachments.get(fileMeta.key) : undefined;
          if(!blob) {
              throw makeError('OFFLINE_ATTACHMENT_MISSING');
          }
          const inputFile = await this.apiFileManager.upload({file: blob, fileName: getFileNameForUpload(blob)});
          inputFile.name = apiFileName;
          let thumbUploadPromise;
          if(thumbMeta?.key && this.canUploadThumb(attachType)) {
              const thumbBlob = await outbox.attachments.get(thumbMeta.key);
              if(thumbBlob) {
                  thumbUploadPromise = this.uploadThumbAndCover({blob: thumbBlob, isCover: !!thumbMeta.isCover, peer: this.appPeersManager.getInputPeerById(peerId)});
              }
          }
          inputMedia = buildUploadedInputMedia({attachType, inputFile, fileType, actionName, attributes, spoiler: options.spoiler, stars: options.stars, isGroupedItem: false});
          await attachUploadedMediaThumb(inputMedia, thumbUploadPromise, this.log);
      }
      const paidStars = options.confirmedPaymentResult?.starsAmount || undefined;
      const invokeSend = () => this.apiManager.invokeApi('messages.sendMedia', this.buildSendMediaParams({
          peerId, inputMedia, caption, randomId, sendEntities, paidStars, suggestedPost: message.suggested_post, options
      }));
      const executeSend = () => inputMedia._ === 'inputMediaDocument' ?
          this.apiFileManager.invokeApiWithReference({context: inputMedia.id, callback: invokeSend}) :
          invokeSend();
      const updates = await this.enqueueSlowModeSend({peerId, messages: [message], scheduleDate: options.scheduleDate, execute: executeSend});
      if(updates) {
          this.apiUpdatesManager.processUpdateMessage(updates);
          this.apiUpdatesManager.processPaidMessageUpdate({paidStars, wereStarsReserved: options.confirmedPaymentResult?.canUndo});
      }
  }
}
