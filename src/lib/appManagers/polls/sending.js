import deferredPromise from '@helpers/cancellablePromise';
import {randomLong} from '@helpers/random';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import getPhotoInput from '@appManagers/utils/photos/getPhotoInput';

function encodePollOptionIndex(index) {
  return new Uint8Array(Array.from(index.toString()).map((c) => c.charCodeAt(0)));
}

function collectUploadingPollMedia(uploadingMedia) {
  return [
    uploadingMedia.description,
    uploadingMedia.explanation,
    ...Array.from(uploadingMedia.pollOptions.values())
  ].filter(Boolean);
}

export class PollsSendingMixin {
  uploadPollMedia(peerId, media) {
    if(media.type === 'sticker') {
      return this.makeStickerPollMedia(media);
    }
    if(media.type === 'link') {
      return this.makeLinkPollMedia(media);
    }
    if(media.type === 'video') {
      return this.uploadVideoPollMedia(peerId, media);
    }
    return this.uploadPhotoPollMedia(peerId, media);
  }

  uploadVideoPollMedia(peerId, media) {
    const mediaTempId = this.appMessagesManager.getMediaTempId();
    const {document, fileType, apiFileName, attachType, attributes, actionName} = this.appMessagesManager.makeDocumentAndMetaForSendingFile({
      file: media.blob,
      objectURL: media.objectUrl,
      isDocument: false,
      mediaTempId,
      width: media.width,
      height: media.height,
      duration: media.duration,
      isAnimated: media.isAnimated,
      thumb: media.thumb,
      isMedia: true
    });
    if(!document)
      throw new Error('Expected a document for poll video media');
    const {deferred, uploadingFileName} = this.appMessagesManager.makeMediaUploadDeferred({file: media.blob});
    const messageMedia = {
      _: 'messageMediaDocument',
      pFlags: {},
      document
    };
    let uploadFileDeferred, uploadThumbnailDeferred;
    this.appMessagesManager.sendSmthLazyLoadQueue.push({
      load: () => {
        const inputMediaPromise = this.appMessagesManager.uploadMediaFile({
          peerId,
          file: media.blob,
          uploadingFileName,
          fileType,
          apiFileName,
          attachType,
          attributes,
          actionName,
          thumb: media.thumb,
          onUploadDeferred: (promise) => {
            uploadFileDeferred = promise;
            this.appMessagesManager.syncSentAndUploadPromises({
              sentDeferred: deferred,
              uploadFileDeferred: promise,
              file: media.blob
            });
          },
          onThumbnailUploadDeferred: (promise) => {
            uploadThumbnailDeferred = promise;
          }
        });
        inputMediaPromise.then(async(inputMedia) => {
          const uploaded = await this.apiManager.invokeApi('messages.uploadMedia', {
            media: inputMedia,
            peer: this.appPeersManager.getInputPeerById(peerId)
          });
          if(uploaded._ !== 'messageMediaDocument')
            throw new Error('Unexpected media type');
          if(uploaded.document._ !== 'document')
            throw new Error('Unexpected document type');
          const doc = this.appDocsManager.saveDoc(uploaded.document);
          deferred.resolve({
            _: 'inputMediaDocument',
            id: getDocumentInput(doc),
            pFlags: {}
          });
        }).catch((e) => deferred.reject(e));
        return uploadFileDeferred;
      }
    });
    return {
      uploadingFileName,
      deferred,
      messageMedia,
      cancel: () => {
        uploadFileDeferred === null || uploadFileDeferred === void 0 ? void 0 : uploadFileDeferred.cancel();
        uploadThumbnailDeferred === null || uploadThumbnailDeferred === void 0 ? void 0 : uploadThumbnailDeferred.cancel();
      }
    };
  }

  uploadPhotoPollMedia(peerId, media) {
    const mediaTempId = this.appMessagesManager.getMediaTempId();
    const {photo} = this.appMessagesManager.makeDocumentAndMetaForSendingFile({
      file: media.blob,
      objectURL: media.objectUrl,
      isDocument: false,
      mediaTempId,
      width: media.width,
      height: media.height,
      isMedia: true
    });
    if(!photo)
      throw new Error('Expected a photo for poll media');
    const {deferred, uploadingFileName} = this.appMessagesManager.makeMediaUploadDeferred({file: media.blob});
    const messageMedia = {
      _: 'messageMediaPhoto',
      pFlags: {},
      photo
    };
    let uploadFileDeferred;
    this.appMessagesManager.sendSmthLazyLoadQueue.push({
      load: () => {
        uploadFileDeferred = this.apiFileManager.upload({file: media.blob, fileName: uploadingFileName});
        this.appMessagesManager.syncSentAndUploadPromises({sentDeferred: deferred, uploadFileDeferred, file: media.blob});
        uploadFileDeferred.then(async(inputFile) => {
          const media = await this.apiManager.invokeApi('messages.uploadMedia', {
            media: {
              _: 'inputMediaUploadedPhoto',
              file: inputFile,
              pFlags: {}
            },
            peer: this.appPeersManager.getInputPeerById(peerId)
          });
          if(media._ !== 'messageMediaPhoto')
            throw new Error('Unexpected media type');
          const photo = this.appPhotosManager.savePhoto(media.photo);
          deferred.resolve({
            _: 'inputMediaPhoto',
            id: getPhotoInput(photo),
            pFlags: {}
          });
        }, (e) => deferred.reject(e));
        return uploadFileDeferred;
      }
    });
    return {
      uploadingFileName,
      deferred,
      messageMedia,
      cancel: () => uploadFileDeferred.cancel()
    };
  }

  makeStickerPollMedia(media) {
    // Stickers are referenced by an existing server document, so there's nothing
    // to upload. We resolve the deferred immediately with an inputMediaDocument.
    const doc = this.appDocsManager.getDoc(media.docId);
    const deferred = deferredPromise();
    deferred.resolve({
      _: 'inputMediaDocument',
      id: getDocumentInput(doc),
      pFlags: {}
    });
    const messageMedia = {
      _: 'messageMediaDocument',
      pFlags: {},
      document: doc
    };
    return {
      uploadingFileName: undefined,
      deferred,
      messageMedia
    };
  }

  makeLinkPollMedia(media) {
    const deferred = deferredPromise();
    deferred.resolve({
      _: 'inputMediaWebPage',
      pFlags: {optional: true},
      url: media.url
    });
    let preview = media.preview;
    const previewWebPage = preview === null || preview === void 0 ? void 0 : preview.webpage;
    if(previewWebPage && previewWebPage._ !== 'webPageNotModified' && previewWebPage.id) {
      const cachedWebPage = this.appWebPagesManager.getCachedWebPage(previewWebPage.id);
      if(cachedWebPage)
        preview = Object.assign(Object.assign({}, preview), {webpage: cachedWebPage});
    }
    const messageMedia = preview || {
      _: 'messageMediaWebPage',
      pFlags: {},
      webpage: {
        _: 'webPageEmpty',
        id: 0,
        url: media.url
      }
    };
    return {
      deferred,
      messageMedia
    };
  }

  startUploadingAllPollMedia(peerId, payload) {
    const uploadBodyMedia = (media) => media && media.type !== 'link' ? this.uploadPollMedia(peerId, media) : undefined;
    const description = uploadBodyMedia(payload.descriptionAttachment);
    const explanation = uploadBodyMedia(payload.explanationAttachment);
    const pollOptions = new Map();
    for(const [index, option] of payload.pollOptions.entries()) {
      if(option.attachment) {
        pollOptions.set(index, this.uploadPollMedia(peerId, option.attachment));
      }
    }
    return {
      description,
      explanation,
      pollOptions
    };
  }

  parseAllPollMarkdown(payload) {
    const toTextAndEntities = (ret) => ({text: ret[0], entities: ret[1]});
    // Note: question and poll options do not support formatting entities
    const question = toTextAndEntities([payload.question, payload.questionEntities]);
    const description = toTextAndEntities(parseMarkdown(payload.description, structuredClone(payload.descriptionEntities)));
    const explanation = toTextAndEntities(parseMarkdown(payload.explanation, structuredClone(payload.explanationEntities)));
    const pollOptions = payload.pollOptions.map((option) => toTextAndEntities([option.text, option.entities]));
    return {
      question,
      description,
      explanation,
      pollOptions
    };
  }

  makePollMedia({peerId, payload, parsedPayload, uploadingMedia}) {
    var _a, _b, _c, _d;
    const pollId = randomLong();
    this.createdPollIds.add(pollId);
    const flag = (value) => value ? true : undefined;
    const pollWithoutAnswers = {
      _: 'poll',
      question: Object.assign({_: 'textWithEntities'}, parsedPayload.question),
      id: pollId,
      hash: undefined,
      pFlags: {
        hide_results_until_close: flag(payload.hideResults),
        multiple_choice: flag(payload.allowMultipleAnswers),
        public_voters: flag(payload.showWhoVoted),
        revoting_disabled: flag(!payload.allowRevoting),
        shuffle_answers: flag(payload.shuffleOptions),
        quiz: flag(payload.hasCorrectAnswer),
        open_answers: flag(payload.allowAddingOptions),
        subscribers_only: flag(payload.restrictToSubscribers),
        creator: true
      },
      countries_iso2: payload.limitByCountry && payload.countriesIso2.length ? payload.countriesIso2 : undefined,
      close_date: ((_a = payload.timeLimit) === null || _a === void 0 ? void 0 : _a.type) === 'timestamp' ? payload.timeLimit.timestamp : undefined,
      close_period: ((_b = payload.timeLimit) === null || _b === void 0 ? void 0 : _b.type) === 'duration' ? payload.timeLimit.duration : undefined
    };
    const answersForMedia = payload.pollOptions.map((_, index) => {
      var _a;
      return ({
        _: 'pollAnswer',
        text: Object.assign({_: 'textWithEntities'}, parsedPayload.pollOptions[index]),
        option: encodePollOptionIndex(index),
        added_by: this.appPeersManager.getOutputPeer(peerId),
        media: (_a = uploadingMedia.pollOptions.get(index)) === null || _a === void 0 ? void 0 : _a.messageMedia
      });
    });
    const pollForMedia = Object.assign(Object.assign({}, pollWithoutAnswers), {answers: answersForMedia});
    const savePollResult = this.appPollsManager.savePoll(pollForMedia, {
      _: 'pollResults',
      total_voters: 0,
      pFlags: {},
      recent_voters: [],
      solution: parsedPayload.explanation.text,
      solution_entities: parsedPayload.explanation.entities,
      solution_media: (_c = uploadingMedia.explanation) === null || _c === void 0 ? void 0 : _c.messageMedia
    });
    const messageMedia = {
      _: 'messageMediaPoll',
      poll: savePollResult.poll,
      results: savePollResult.results,
      attached_media: (_d = uploadingMedia.description) === null || _d === void 0 ? void 0 : _d.messageMedia
    };
    return {
      pollWithoutAnswers,
      messageMedia
    };
  }

  async invokeSendPoll({peerId, params, randomId, pollWithoutAnswers, payload, parsedPayload, uploadingMedia}) {
    var _b, _c, _d, _e;
    const getCorrectAnswers = () => {
      const result = payload.pollOptions
        .map((option, index) => ({option, index}))
        .filter(({option}) => option.checked)
        .map(({index}) => index);
      if(!result.length)
        return;
      return result;
    };
    const inputMediaPoll = {
      _: 'inputMediaPoll',
      poll: Object.assign(Object.assign({}, pollWithoutAnswers), {
        hash: 0,
        question: {
          _: 'textWithEntities',
          text: parsedPayload.question.text,
          entities: this.appMessagesManager.getInputEntities(parsedPayload.question.entities) || []
        },
        answers: await Promise.all(parsedPayload.pollOptions.map(async(option, index) => {
          var _a;
          const text = {
            _: 'textWithEntities',
            text: option.text,
            entities: this.appMessagesManager.getInputEntities(option.entities) || []
          };
          const media = await ((_a = uploadingMedia.pollOptions.get(index)) === null || _a === void 0 ? void 0 : _a.deferred);
          return media ? {
            _: 'inputPollAnswer',
            text,
            media
          } : {
            _: 'pollAnswer',
            text,
            option: encodePollOptionIndex(index)
          };
        }))
      }),
      correct_answers: getCorrectAnswers(),
      attached_media: await ((_b = uploadingMedia.description) === null || _b === void 0 ? void 0 : _b.deferred),
      solution: parsedPayload.explanation.text || undefined,
      solution_entities: parsedPayload.explanation.text ? this.appMessagesManager.getInputEntities(parsedPayload.explanation.entities) || [] : undefined,
      solution_media: await ((_c = uploadingMedia.explanation) === null || _c === void 0 ? void 0 : _c.deferred)
    };
    const paidStars = ((_d = params.confirmedPaymentResult) === null || _d === void 0 ? void 0 : _d.starsAmount) || undefined;
    const updates = await this.apiManager.invokeApi('messages.sendMedia', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      media: inputMediaPoll,
      message: parsedPayload.description.text,
      entities: this.appMessagesManager.getInputEntities(parsedPayload.description.entities) || [],
      random_id: randomId,
      reply_to: params.replyTo,
      schedule_date: params.scheduleDate,
      schedule_repeat_period: params.scheduleRepeatPeriod || undefined,
      silent: params.silent,
      send_as: params.sendAsPeerId ? this.appPeersManager.getInputPeerById(params.sendAsPeerId) : undefined,
      update_stickersets_order: params.updateStickersetOrder,
      invert_media: params.invertMedia,
      effect: params.effect,
      allow_paid_stars: paidStars
    });
    this.apiUpdatesManager.processUpdateMessage(updates);
    this.apiUpdatesManager.processPaidMessageUpdate({
      paidStars,
      wereStarsReserved: (_e = params.confirmedPaymentResult) === null || _e === void 0 ? void 0 : _e.canUndo
    });
  }

  async sendPollMessage(params, payload) {
    var _a, _b;
    if(params.ephemeral) {
      return;
    }
    const peerId = this.appPeersManager.getPeerMigratedTo(params.peerId) || params.peerId;
    this.appMessagesManager.stripEphemeralReply(params);
    await this.appMessagesManager.checkSendOptions(params);
    const message = this.appMessagesManager.generateOutgoingMessage(peerId, params);
    const uploadingMedia = this.startUploadingAllPollMedia(peerId, payload);
    const parsedPayload = this.parseAllPollMarkdown(payload);
    const {pollWithoutAnswers, messageMedia} = this.makePollMedia({peerId, payload, parsedPayload, uploadingMedia});
    const pollId = messageMedia.poll.id;
    const allUploadingMedia = collectUploadingPollMedia(uploadingMedia);
    this.tempMessageByPollId.set(pollId, message);
    this.uploadingFileNamesByPollId.set(pollId, {
      description: (_a = uploadingMedia.description) === null || _a === void 0 ? void 0 : _a.uploadingFileName,
      explanation: (_b = uploadingMedia.explanation) === null || _b === void 0 ? void 0 : _b.uploadingFileName,
      answers: payload.pollOptions.map((_, i) => {
        var _a;
        return (_a = uploadingMedia.pollOptions.get(i)) === null || _a === void 0 ? void 0 : _a.uploadingFileName;
      })
    });
    const cancelCallbacks = allUploadingMedia.map((item) => item.cancel).filter(Boolean);
    this.uploadingCancelCallbacks.set(pollId, cancelCallbacks);
    Promise.all(allUploadingMedia.map((item) => item.deferred)).catch(() => {
      // Run canceling for others in case one fails
      this.runUploadingCancelCallbacksForPoll(pollId);
    }).finally(() => {
      this.uploadingCancelCallbacks.delete(pollId);
      this.uploadingFileNamesByPollId.delete(pollId);
      // Was needed for canceling the uploads, get rid of it now
      this.tempMessageByPollId.delete(pollId);
    });
    message.media = messageMedia;
    message.message = parsedPayload.description.text;
    message.entities = parsedPayload.description.entities;
    message.uploadingFileName = allUploadingMedia.map((item) => item.uploadingFileName).filter(Boolean);
    message.send = async() => {
      var _a, _b;
      try {
        await this.invokeSendPoll({
          peerId,
          params,
          randomId: message.random_id,
          pollWithoutAnswers,
          payload,
          parsedPayload,
          uploadingMedia
        });
      } catch(err) {
        const error = err;
        const repayRequest = this.appMessagesManager.repayRequestHandler.tryRegisterRequest({
          error,
          messageCount: 1,
          paidStars: ((_a = params.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.starsAmount) || undefined,
          repayCallback: (override) => {
            this.sendPollMessage(Object.assign(Object.assign({}, params), override), payload);
          },
          wereStarsReserved: (_b = params.confirmedPaymentResult) === null || _b === void 0 ? void 0 : _b.canUndo
        });
        this.appMessagesManager.toggleError(message, error, repayRequest);
      }
    };
    this.appMessagesManager.beforeMessageSending(message, {
      isScheduled: !!params.scheduleDate || undefined,
      threadId: params.threadId
    });
  }

  getUploadingFileNamesForPoll(pollId) {
    return this.uploadingFileNamesByPollId.get(pollId);
  }

  runUploadingCancelCallbacksForPoll(pollId) {
    const callbacks = this.uploadingCancelCallbacks.get(pollId);
    callbacks === null || callbacks === void 0 ? void 0 : callbacks.forEach((callback) => {
      try {
        callback === null || callback === void 0 ? void 0 : callback();
      } catch(_a) { }
    });
    this.uploadingCancelCallbacks.delete(pollId);
  }

  getRandomIdByUploadingFileName(filename) {
    var _a, _b;
    let pollId;
    for(const [id, uploadingFileNames] of this.uploadingFileNamesByPollId.entries()) {
      if(uploadingFileNames.description === filename)
        pollId = id;
      if((_a = uploadingFileNames.answers) === null || _a === void 0 ? void 0 : _a.includes(filename))
        pollId = id;
      if(uploadingFileNames.explanation === filename)
        pollId = id;
    }
    return pollId ? (_b = this.tempMessageByPollId.get(pollId)) === null || _b === void 0 ? void 0 : _b.random_id : undefined;
  }
}
