import {getOverlayRoot} from '@helpers/appWindow';
import PopupElement from '.';
import {toastNew} from '@components/toast';
import SendContextMenu from '@components/chat/sendContextMenu';
import {i18n} from '@lib/langPack';
import calcImageInBox from '@helpers/calcImageInBox';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import MEDIA_MIME_TYPES_SUPPORTED from '@environment/mediaMimeTypesSupport';
import {canConvertGifToVideo, canConvertGifToVideoSync} from '@helpers/gifToVideo';
import {isMovFileWithinSize} from '@helpers/movToVideo';
import getFileMimeType, {normalizeFileMimeType} from '@helpers/files/getFileMimeType';
import deferredPromise from '@helpers/cancellablePromise';
import {ObjectURLScope} from '@helpers/objectUrl';
import noop from '@helpers/noop';
import replaceContent from '@helpers/dom/replaceContent';
import prepareAlbum from '@components/prepareAlbum';
import animationIntersector from '@components/animationIntersector';
import {doubleRaf, fastRafPromise} from '@helpers/schedulers';
import defineNotNumerableProperties from '@helpers/object/defineNotNumerableProperties';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import InputFieldMessage from '@components/inputFieldMessage';
import {IS_MOV_SUPPORTED} from '@environment/videoSupport';
import AUDIO_MIME_TYPES_SUPPORTED from '@environment/audioMimeTypeSupport';
import wrapDraft from '@components/wrappers/draft';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import {ChatType} from '@components/chat/chatType';
import pause from '@helpers/schedulers/pause';
import SelectedEffect from '@components/chat/selectedEffect';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {mountMediaEditorProgress} from '@components/mediaEditor/renderProgress';
import {delay} from '@components/mediaEditor/utils';
import ListenerSetter from '@helpers/listenerSetter';
import {MAX_EDITABLE_VIDEO_SIZE} from '@components/mediaEditor/support';
import {animateValue} from '@helpers/animateValue';
import {lerp} from '@helpers/lerp';
import {attachContextMenuListener} from '@helpers/dom/attachContextMenuListener';
import cancelEvent from '@helpers/dom/cancelEvent';
import ButtonMenu from '@components/buttonMenu';
import contextMenuController from '@helpers/contextMenuController';
import {makeDateFromTimestamp} from '@helpers/date/makeDateFromTimestamp';
import Section from '@components/section';
import {
  MAX_WIDTH,
  modifyMimeTypeForTelegram,
  scaleImageForTelegram,
  wrapMediaEditorBlobInFile
} from '@components/popups/newMedia/constants';
import {
  buildHeaderMenuButtons,
  performNewMediaSend
} from '@components/popups/newMedia/sendFlow';
import {
  applyMediaSpoilerItem,
  attachDocumentItem,
  attachGifDocumentItem,
  attachMediaItem,
  convertGifMedia,
  convertMovMedia,
  getMediaConversion,
  removeMediaSpoilerItem
} from '@components/popups/newMedia/attachments';
import '@components/popups/mediaAttacher.scss';
import backend from '@backend';
import {ChatRight} from '@backend/model';
import {SEND_WHEN_ONLINE_TIMESTAMP} from '@backend/constants';

let currentPopup;

export function getCurrentNewMediaPopup() {
  return currentPopup;
}

export default class PopupNewMedia extends PopupElement {
  constructor(chat, inputFiles, willAttachType, ignoreInputValue, gifDocument, pinnedEphemeralSendingParams) {
    super('popup-send-photo popup-new-media', {
      closable: true,
      withConfirm: true,
      confirmShortcutIsSendShortcut: true,
      body: true,
      title: true,
      scrollable: true
    });
    this.chat = chat;
    this.ignoreInputValue = ignoreInputValue;
    this.canShowActions = false;
    this.cachedMediaEditorFiles = new WeakMap();
    this.actionsMenuListenerSetter = new ListenerSetter();
    this.isMediaEditorOpen = false;
    this.ephemeralComposer = false;
    this.files = [];
    this.pendingEditResults = new WeakMap();
    this.convertedFiles = new WeakMap();
    this.failedConversions = new WeakSet();
    this.fileConversions = new Map();
    this.openAnimationDeferred = deferredPromise();

    this.onScroll = () => {
      const {input} = this.messageInputField;
      this.scrollable.onAdditionalScroll();
      if(input.scrollTop > 0 && input.scrollHeight > 130) {
        this.scrollable.container.classList.remove('scrolled-end');
      }
      this.scrollable.container.addEventListener('scroll', () => {
        const actions = this.activeActionsMenu;
        if(!actions || !this.activeActionsMenuItemDiv) {
          return;
        }
        const bcr = this.activeActionsMenuItemDiv.getBoundingClientRect();
        if(!this.canShowActionsForBcr(bcr)) {
          return void this.hideActiveActionsMenu();
        }
        actions.style.left = bcr.left + bcr.width / 2 + 'px';
        actions.style.top = bcr.bottom + 'px';
      });
    };

    this.onKeyDown = (e) => {
      const target = e.target;
      const {input} = this.messageInputField;
      if(target !== input) {
        if(target.tagName === 'INPUT' || target.isContentEditable || this.isMediaEditorOpen) {
          return;
        }
        input.focus();
        placeCaretAtEnd(input);
      }
    };

    this.attachFile = (file, oldParams) => {
      const willAttach = this.willAttach;
      const shouldCompress = this.shouldCompress(file);
      const itemDiv = document.createElement('div');
      itemDiv.classList.add('popup-item');
      const params = Object.assign({file}, oldParams || {});
      defineNotNumerableProperties(params, ['scaledBlob', 'middlewareHelper', 'objectURLs', 'itemDiv', 'mediaSpoiler']);
      params.middlewareHelper = this.lateMiddlewareHelper.get().create();
      params.objectURLs = new ObjectURLScope();
      params.itemDiv = itemDiv;
      const middleware = params.middlewareHelper.get();
      middleware.onDestroy(() => params.objectURLs.dispose());
      const promise = this.gifDocument ?
        this.attachGifDocument(params) :
        (shouldCompress ? this.attachMedia(params) : this.attachDocument(params));
      willAttach.sendFileDetails.push(params);
      return promise.catch((err) => {
        itemDiv.style.backgroundColor = 'var(--ds-color-black)';
        console.error('error rendering file', err);
      }).finally(() => {
        if(!middleware()) {
          params.objectURLs.dispose();
        }
      });
    };

    const starsStore = {
      hasMessage: false,
      isGrouped: true,
      attachedFiles: this.files.length,
      starsAmount: this.chat.starsAmount || 0
    };
    const shouldCountMessage = () => +starsStore.hasMessage * +(!starsStore.isGrouped && starsStore.attachedFiles > 1);
    const totalMessages = () => +shouldCountMessage() + starsStore.attachedFiles;
    const totalStars = () => starsStore.starsAmount * totalMessages();
    this.starsState = {
      store: starsStore,
      set: (patch) => Object.assign(starsStore, patch),
      totalMessages,
      totalStars
    };

    const sendingParams = pinnedEphemeralSendingParams || this.chat.getMessageSendingParams();
    const hasEphemeralReply = backend.model.message.isEphemeralReplyTarget(sendingParams.replyTo) ||
      (!!sendingParams.replyToMsgId && backend.model.message.isEphemeralId(sendingParams.replyToMsgId));
    if(sendingParams.ephemeral && hasEphemeralReply) {
      this.pinnedEphemeralSendingParams = {
        ephemeral: true,
        ephemeralReceiverId: sendingParams.ephemeralReceiverId,
        peerId: sendingParams.peerId,
        threadId: sendingParams.threadId,
        replyToMsgId: sendingParams.replyToMsgId,
        replyTo: sendingParams.replyTo
      };
    }
    this.ephemeralComposer = !!sendingParams.ephemeral;
    if(this.ephemeralComposer && inputFiles.length > 1) {
      inputFiles = inputFiles.slice(0, 1);
      toastNew({langPackKey: 'Ephemeral.SingleAttachment'});
    }
    this.files = inputFiles.map((inputFile) => {
      if(!('file' in inputFile)) {
        return normalizeFileMimeType(inputFile);
      }
      const file = normalizeFileMimeType(inputFile.file);
      this.pendingEditResults.set(file, inputFile.editResult);
      return file;
    });
    this.animationGroup = 'NEW-MEDIA';
    this.gifDocument = gifDocument;
    canConvertGifToVideo();
    this.construct(willAttachType);
  }

  static async canSend({peerId, onlyVisible, threadId}) {
    const actions = [
      ChatRight.SEND_PHOTOS,
      ChatRight.SEND_VIDEOS,
      ChatRight.SEND_DOCUMENTS,
      ChatRight.SEND_AUDIOS,
      ChatRight.SEND_GIFS
    ];
    const actionsPromises = actions.map((action) => {
      return peerId.isAnyChat() && !onlyVisible ?
        backend.chats.hasRights(peerId.toChatId(), action, undefined, threadId ? true : undefined) :
        true;
    });
    const out = {};
    const results = await Promise.all(actionsPromises);
    actions.forEach((action, idx) => {
      out[action] = results[idx];
    });
    return out;
  }

  async construct(willAttachType) {
    this.willAttach = {
      type: willAttachType,
      sendFileDetails: [],
      group: true
    };
    const {captionLength: captionMaxLength, fileSize} = await backend.session.getLimits();
    this.captionLengthMax = captionMaxLength;
    this.maxUploadSize = fileSize;
    const canSend = await PopupNewMedia.canSend(Object.assign(
      Object.assign({}, this.chat.getMessageSendingParams()),
      {onlyVisible: true}
    ));
    attachClickEvent(this.btnConfirm, async() => {
      await pause(0);
      return this.send();
    }, {listenerSetter: this.listenerSetter});

    const btnMenu = ButtonMenuToggle({
      listenerSetter: this.listenerSetter,
      direction: 'bottom-left',
      buttons: buildHeaderMenuButtons(this, canSend)
    });
    this.header.append(btnMenu);
    this.btnConfirm.remove();
    this.mediaContainer = document.createElement('div');
    this.mediaContainer.classList.add('popup-photo');
    this.scrollable.container.append(this.mediaContainer);

    let draft;
    if(!this.ignoreInputValue) {
      this.wasDraft = this.chat.input.getCurrentInputAsDraft();
      if(this.wasDraft) {
        draft = wrapDraft(this.wasDraft, {
          wrappingForPeerId: this.chat.peerId,
          animationGroup: this.animationGroup,
          middleware: this.lateMiddlewareHelper.get()
        });
        this.chat.input.messageInputField.value = '';
      }
    }

    const inputFieldContainer = InputFieldMessage({
      maxLength: this.captionLengthMax,
      animationGroup: this.animationGroup,
      listenerSetter: this.listenerSetter,
      onScroll: this.onScroll,
      onInput: (hasValue) => {
        this.starsState.set({hasMessage: hasValue});
        this.updateEphemeralComposer();
      },
      stars: this.starsState.totalStars,
      draft,
      ref: (inputField) => {
        this.messageInputField = inputField;
      },
      btnConfirm: this.btnConfirm,
      chatInput: this.chat.input
    });
    this.container.append(inputFieldContainer);
    this.lateMiddlewareHelper.onDestroy(() => inputFieldContainer.destroy?.());
    this.updateEphemeralComposer();
    this.listenerSetter.add(this.scrollable.container)('scroll', this.onScroll);
    if(this.chat.input.editMessage) {
      this.willAttach.invertMedia = backend.model.message.isInvertMedia(this.chat.input.editMessage) || undefined;
    }
    this.attachFiles();
    this.addEventListener('close', () => {
      this.files.length = 0;
      this.willAttach.sendFileDetails.length = 0;
      this.hideActiveActionsMenu();
      if(currentPopup === this) {
        currentPopup = undefined;
      }
    });

    if(this.chat.type === ChatType.Scheduled && this.isEditing()) {
      attachContextMenuListener({
        element: this.btnConfirm,
        callback: async(e) => {
          cancelEvent(e);
          const element = await ButtonMenu({
            buttons: [{
              text: 'MessageScheduleEditTime',
              icon: 'schedule',
              onClick: () => {
                const editMessage = this.chat.input.editMessage;
                this.chat.input.scheduleSending(
                  () => this.send(true),
                  editMessage?.date ? makeDateFromTimestamp(editMessage.date) : undefined,
                  backend.model.message.scheduleRepeatPeriod(editMessage)
                );
              }
            }],
            listenerSetter: this.listenerSetter
          });
          element.classList.add('menu-send', 'top-left');
          this.container.append(element);
          await fastRafPromise();
          contextMenuController.openBtnMenu(element, () => {
            setTimeout(() => {
              element.remove();
            }, 400);
          });
        },
        listenerSetter: this.listenerSetter
      });
    }

    if(this.chat.type !== ChatType.Scheduled && !this.isEditing()) {
      let currentEffect = this.wasDraft?.effect;
      const selectedEffectEl = SelectedEffect({effect: currentEffect});
      this.effect = () => currentEffect;
      this.setEffect = (next) => {
        currentEffect = next;
        selectedEffectEl.setEffect(next);
      };
      this.btnConfirm.append(selectedEffectEl);
      this.lateMiddlewareHelper.onDestroy(() => selectedEffectEl.dispose?.());
      const sendMenu = new SendContextMenu({
        onSilentClick: () => {
          this.chat.input.sendSilent = true;
          this.send();
        },
        onScheduleClick: () => {
          this.chat.input.scheduleSending(() => {
            this.send();
          });
        },
        onSendWhenOnlineClick: () => {
          this.chat.input.setScheduleTimestamp(SEND_WHEN_ONLINE_TIMESTAMP, () => {
            this.send();
          });
        },
        openSide: 'top-left',
        onContextElement: this.btnConfirm,
        middleware: this.middlewareHelper.get(),
        canSendWhenOnline: this.chat.input.canSendWhenOnline,
        onRef: (element) => {
          this.container.append(element);
        },
        onOpen: () => !this.ephemeralComposer,
        withEffects: () => this.chat.peerId.isUser() && this.chat.peerId !== backend.session.peekMyId(),
        effect: this.effect,
        onEffect: this.setEffect
      });
      sendMenu?.setPeerParams({peerId: this.chat.peerId, isPaid: !!this.chat.starsAmount});
    }

    currentPopup = this;
  }

  canConvertGif(file) {
    return canConvertGifToVideoSync() &&
      file.size <= MAX_EDITABLE_VIDEO_SIZE &&
      !this.failedConversions.has(file);
  }

  canConvertMov(file) {
    return 'lastModified' in file &&
      isMovFileWithinSize(file, this.maxUploadSize) &&
      !this.failedConversions.has(file);
  }

  isMediaFile(file) {
    return MEDIA_MIME_TYPES_SUPPORTED.has(getFileMimeType(file)) || this.canConvertMov(file);
  }

  hasUnpayableMedia() {
    return !!this.gifDocument || this.files.some((file) => {
      const mimeType = getFileMimeType(file);
      if(mimeType === 'image/gif') {
        return !this.convertedFiles.has(file) && !this.canConvertGif(file);
      }
      if(mimeType === 'video/quicktime' && !IS_MOV_SUPPORTED) {
        return !this.convertedFiles.has(file) && !this.canConvertMov(file);
      }
      return false;
    });
  }

  getEphemeralCommandResolution(caption) {
    if(caption === undefined) {
      if(!this.messageInputField) {
        return {state: 'none'};
      }
      caption = getRichValueWithCaret(this.messageInputField.input, true, false).value;
    }
    return this.chat.input.getEphemeralCommandResolution(caption || '');
  }

  isEphemeralComposerMode(caption) {
    return !!this.pinnedEphemeralSendingParams || this.getEphemeralCommandResolution(caption).state !== 'none';
  }

  updateEphemeralComposer() {
    const ephemeralComposer = this.isEphemeralComposerMode();
    const changed = ephemeralComposer !== this.ephemeralComposer;
    this.ephemeralComposer = ephemeralComposer;
    this.element.classList.toggle('is-ephemeral-composer', ephemeralComposer);
    if(!changed || !ephemeralComposer) {
      return;
    }
    if(this.files.length > 1) {
      this.files.splice(1);
      toastNew({langPackKey: 'Ephemeral.SingleAttachment'});
      if(this.willAttach.sendFileDetails.length) {
        this.attachFiles();
      }
    }
    if(this.willAttach.stars) {
      this.setPaidMedia(undefined);
    }
  }

  async canSendPaidMedia() {
    if(this.ephemeralComposer || this.isEditing() || this.hasUnpayableMedia()) {
      return false;
    }
    return backend.model.peer.isBroadcastChannel(await backend.peers.get(this.chat.peerId)) &&
      backend.model.peer.isPaidMediaAllowed(await backend.profile.getFull({peerId: this.chat.peerId}));
  }

  willSendPaidMedia() {
    return this.willAttach.stars &&
      this.willAttach.type === 'media' &&
      !this.hasUnpayableMedia() &&
      this.willAttach.sendFileDetails.length <= 10;
  }

  setPaidMedia(stars) {
    this.willAttach.stars = stars;
    this.changeSpoilers(!!stars);
    this.setUnlockPlaceholders();
  }

  setUnlockPlaceholders() {
    const {stars} = this.willAttach;
    this.mediaContainer.querySelectorAll('.popup-item-album, .popup-item-media:not(.grouped-item)').forEach((element) => {
      const className = 'extended-media-buy';
      element.querySelector(`.${className}`)?.remove();
      if(!this.willSendPaidMedia()) {
        return;
      }
      const priceEl = document.createElement('span');
      priceEl.classList.add(className);
      priceEl.append(i18n('PaidMedia.Unlock', [paymentsWrapCurrencyAmount(stars, backend.constants.virtualCurrency)]));
      element.append(priceEl);
    });
  }

  applyMediaSpoiler(item, noAnimation) {
    return applyMediaSpoilerItem(this, item, noAnimation);
  }

  removeMediaSpoiler(item) {
    removeMediaSpoilerItem(item);
  }

  appendDrops(element) {
    this.body.append(element);
  }

  partition(mimeTypes = MEDIA_MIME_TYPES_SUPPORTED) {
    const media = [];
    const files = [];
    const audio = [];
    this.willAttach.sendFileDetails.forEach((d) => {
      if(mimeTypes.has(getFileMimeType(d.file)) || (mimeTypes.has('video/mp4') && this.canConvertMov(d.file))) {
        media.push(d);
      } else if(AUDIO_MIME_TYPES_SUPPORTED.has(getFileMimeType(d.file))) {
        audio.push(d);
      } else {
        files.push(d);
      }
    });
    return {media, files, audio};
  }

  mediaCount() {
    return this.partition().media.length;
  }

  hasAnyMedia() {
    return this.mediaCount() > 0;
  }

  messagesCount() {
    let count = 0;
    this.iterate(() => {
      ++count;
    });
    return count;
  }

  canGroupSomething() {
    const {media, files, audio} = this.partition();
    return media.length > 1 || files.length > 1 || audio.length > 1;
  }

  canToggleSpoilers(toggle, single) {
    if(this.willSendPaidMedia()) {
      return false;
    }
    let good = this.willAttach.type === 'media' && this.hasAnyMedia();
    if(single && good) {
      good = !!this.gifDocument || this.files.length === 1;
    }
    if(good) {
      const media = this.willAttach.sendFileDetails.filter((d) => this.isMediaFile(d.file));
      const mediaWithSpoilers = media.filter((d) => d.mediaSpoiler);
      good = single ? true : media.length > 1;
      if(good) {
        good = toggle ? media.length !== mediaWithSpoilers.length : media.length === mediaWithSpoilers.length;
      }
    }
    return good;
  }

  changeType(type) {
    if(type === 'document') {
      this.moveCaption(false);
    }
    this.willAttach.type = type;
    this.attachFiles();
  }

  changeGroup(group) {
    this.willAttach.group = group;
    this.attachFiles();
    this.starsState.set({isGrouped: group});
  }

  changeSpoilers(toggle) {
    this.partition().media.forEach((item) => {
      if(toggle && !item.mediaSpoiler) {
        this.applyMediaSpoiler(item);
      } else if(!toggle && item.mediaSpoiler) {
        this.removeMediaSpoiler(item);
      }
    });
  }

  canMoveCaption() {
    return !this.messageInputField.isEmpty() && this.willAttach.type === 'media';
  }

  moveCaption(above) {
    this.willAttach.invertMedia = above || undefined;
  }

  addFiles(files) {
    files = files.map(normalizeFileMimeType);
    if(!this.canHaveMultipleFiles() && this.files.length) {
      if(files.length) {
        this.files.splice(0, Infinity, files[0]);
        this.attachFiles();
      }
      return;
    }
    if(!this.canHaveMultipleFiles()) {
      files.splice(1);
    }
    const toPush = files.filter((file) => {
      const found = this.files.find((_file) => {
        return _file.lastModified === file.lastModified && _file.name === file.name && _file.size === file.size;
      });
      return !found;
    });
    if(toPush.length) {
      this.files.push(...toPush);
      if(this.willAttach.stars) {
        if(this.hasUnpayableMedia()) {
          this.setPaidMedia(undefined);
        } else if(this.files.length > 10) {
          this.changeSpoilers(false);
        }
      }
      this.attachFiles();
    }
  }

  prepareEditedFileForSending(params) {
    const editResult = params.editResult?.getResult();
    if(!editResult || editResult instanceof Promise) {
      return undefined;
    }
    return this.wrapMediaEditorBlobInFile(params.file, editResult.blob, params.editResult?.isVideo);
  }

  async send(force = false) {
    try {
      return await this.performSend(force);
    } finally {
      this.chat.input.resetSendingFlags();
    }
  }

  performSend(force = false) {
    return performNewMediaSend(this, PopupNewMedia, force);
  }

  modifyMimeTypeForTelegram(mimeType) {
    return modifyMimeTypeForTelegram(mimeType);
  }

  scaleImageForTelegram(image, mimeType, fileSize, objectURLs, convertIncompatible) {
    return scaleImageForTelegram(image, mimeType, fileSize, objectURLs, convertIncompatible);
  }

  updateConfirmLock() {
    const pendingEdit = this.willAttach.sendFileDetails.some((params) => params.editResult?.getResult() instanceof Promise);
    this.btnConfirmOnEnter.disabled = this.isMediaEditorOpen || pendingEdit || this.fileConversions.size > 0;
  }

  mountItemProgress(itemDiv, creationProgress, promise) {
    const div = document.createElement('div');
    const dispose = mountMediaEditorProgress(div, creationProgress);
    itemDiv.append(div);
    promise.finally(() => {
      div.remove();
      dispose();
    }).catch(noop);
  }

  getMediaConversion(file) {
    return getMediaConversion(this, file);
  }

  convertGifMedia(params) {
    return convertGifMedia(this, params);
  }

  convertMovMedia(params) {
    return convertMovMedia(this, params);
  }

  attachMedia(params) {
    return attachMediaItem(this, params);
  }

  removeFile(params) {
    const idx = this.files.findIndex((file) => file === params.file);
    if(idx < 0) {
      return;
    }
    this.hideActiveActionsMenu();
    this.files.splice(idx, 1);
    this.files.length ? this.attachFiles() : this.destroy();
  }

  async hideActiveActionsMenu() {
    this.actionsMenuListenerSetter.removeAll();
    const el = this.activeActionsMenu;
    this.activeActionsMenu = this.activeActionsMenuItemDiv = undefined;
    if(!el) {
      return;
    }
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    await delay(200);
    el?.remove();
  }

  wrapMediaEditorBlobInFile(originalFile, editedBlob, isVideo) {
    return wrapMediaEditorBlobInFile(this.cachedMediaEditorFiles, originalFile, editedBlob, isVideo);
  }

  attachDocument(params) {
    return attachDocumentItem(this, params);
  }

  attachGifDocument(params) {
    return attachGifDocumentItem(this, params);
  }

  shouldCompress(file) {
    return this.willAttach.type === 'media' && this.isMediaFile(file);
  }

  onRender() {
    if(this.element.classList.contains('active')) {
      return;
    }
    this.listenerSetter.add(getOverlayRoot())('keydown', this.onKeyDown);
    animationIntersector.setOnlyOnePlayableGroup(this.animationGroup);
    this.addEventListener('close', () => {
      animationIntersector.setOnlyOnePlayableGroup();
      if(!this.ignoreInputValue && this.wasDraft) {
        this.chat.input.setDraft(this.wasDraft, false, true);
      }
    });
    this.show();
    const resolveOpenAnimation = () => this.openAnimationDeferred.resolve();
    this.listenerSetter.add(this.element)('transitionend', resolveOpenAnimation, {once: true});
    pause(400).then(resolveOpenAnimation);
  }

  setStarsAmount(starsAmount) {
    this.starsState.set({starsAmount});
  }

  getTitleSubject() {
    const {willAttach, files} = this;
    if(this.gifDocument) {
      return ['gif', 1];
    }
    if(willAttach.type === 'document') {
      return ['file', files.length];
    }
    let foundPhotos = 0;
    let foundVideos = 0;
    let foundFiles = 0;
    files.forEach((file) => {
      const mimeType = getFileMimeType(file);
      if(mimeType === 'image/gif') {
        ++foundVideos;
      } else if(mimeType.startsWith('image/')) {
        ++foundPhotos;
      } else if(mimeType.startsWith('video/')) {
        ++foundVideos;
      } else {
        ++foundFiles;
      }
    });
    if([foundPhotos, foundVideos, foundFiles].filter((n) => n > 0).length > 1) {
      return ['file', files.length];
    }
    if(foundPhotos) {
      return ['photo', foundPhotos];
    }
    if(foundVideos) {
      return ['video', foundVideos];
    }
    return ['file', foundFiles];
  }

  setTitle() {
    const {title} = this;
    const [kind, count] = this.getTitleSubject();
    if(this.isEditing()) {
      const replaceKeys = {
        gif: 'ReplaceGIF',
        photo: 'ReplacePhoto',
        video: 'ReplaceVideo',
        file: 'ReplaceFile'
      };
      replaceContent(title, i18n(replaceKeys[kind]));
      return;
    }
    const sendKeys = {
      gif: 'PreviewSender.SendGif',
      photo: 'PreviewSender.SendPhoto',
      video: 'PreviewSender.SendVideo',
      file: 'PreviewSender.SendFile'
    };
    replaceContent(title, i18n(sendKeys[kind], [count]));
  }

  appendMediaToContainer(params) {
    if(this.shouldCompress(params.file)) {
      this.currentFileSection = undefined;
      const size = calcImageInBox(params.width, params.height, MAX_WIDTH, 320);
      params.itemDiv.style.width = size.width + 'px';
      params.itemDiv.style.height = size.height + 'px';
      this.mediaContainer.append(params.itemDiv);
      return;
    }
    if(!this.currentFileSection) {
      const items = document.createElement('div');
      Section({
        class: 'popup-send-photo-documents',
        ref: (ref) => {
          this.currentFileSection = ref;
        },
        children: [items]
      });
      this.mediaContainer.append(this.currentFileSection);
      this.currentFileSection = items;
    }
    this.currentFileSection.append(params.itemDiv);
  }

  hasGif() {
    return this.willAttach.sendFileDetails.some((params) => params.isAnimated);
  }

  canCheckIfHasGif() {
    return this.willAttach.sendFileDetails.every((params) => !(params?.editResult?.getResult() instanceof Promise));
  }

  iterate(cb) {
    const {sendFileDetails} = this.willAttach;
    if(!this.willAttach.group || (this.hasGif() && !this.willSendPaidMedia())) {
      sendFileDetails.forEach((p) => cb([p]));
      return;
    }
    const length = sendFileDetails.length;
    for(let i = 0; i < length;) {
      const firstFile = sendFileDetails[i].file;
      let k = 0;
      let isAudio;
      for(; k < 10 && i < length; ++i, ++k) {
        const file = sendFileDetails[i].file;
        const _isAudio = AUDIO_MIME_TYPES_SUPPORTED.has(getFileMimeType(file));
        isAudio ??= _isAudio;
        if(_isAudio !== isAudio || this.shouldCompress(firstFile) !== this.shouldCompress(file)) {
          break;
        }
      }
      cb(sendFileDetails.slice(i - k, i));
    }
  }

  attachFiles() {
    const {files, willAttach, mediaContainer} = this;
    if(!this.canHaveMultipleFiles() && files.length > 1) {
      files.splice(1);
    }
    const oldSendFileDetails = willAttach.sendFileDetails.splice(0, willAttach.sendFileDetails.length);
    const getPendingEditResult = (file) => {
      const pendingEditResult = this.pendingEditResults.get(file);
      this.pendingEditResults.delete(file);
      return pendingEditResult;
    };
    const promises = this.gifDocument ? [this.attachFile(this.gifDocument)] : files.map((file) => {
      const oldParams = oldSendFileDetails.find((o) => o.file === file);
      const editResult = oldParams?.editResult || getPendingEditResult(file);
      return this.attachFile(file, editResult ? {editResult} : undefined);
    });
    this.canShowActions = false;
    Promise.all(promises).then(() => {
      mediaContainer.replaceChildren();
      oldSendFileDetails.forEach((params) => {
        params.middlewareHelper.destroy();
      });
      this.currentFileSection = undefined;
      const filesLength = this.gifDocument ? 1 : files.length;
      this.starsState.set({attachedFiles: filesLength, isGrouped: this.willAttach?.group && !this.hasGif()});
      if(!filesLength) {
        return;
      }
      this.setTitle();
      this.iterate((sendFileDetails) => {
        const shouldCompress = this.shouldCompress(sendFileDetails[0].file);
        if(shouldCompress && sendFileDetails.length > 1) {
          this.currentFileSection = undefined;
          const albumContainer = document.createElement('div');
          albumContainer.classList.add('popup-item-album', 'popup-item');
          albumContainer.append(...sendFileDetails.map((s) => s.itemDiv));
          prepareAlbum({
            container: albumContainer,
            items: sendFileDetails.map((o) => ({w: o.width, h: o.height})),
            maxWidth: MAX_WIDTH,
            minWidth: 100,
            spacing: 2
          });
          mediaContainer.append(albumContainer);
        } else {
          sendFileDetails.forEach((params) => {
            this.appendMediaToContainer(params);
          });
        }
        if(!shouldCompress) {
          return;
        }
        sendFileDetails.forEach((params) => {
          const oldParams = oldSendFileDetails.find((o) => o.file === params.file);
          if(oldParams?.mediaSpoiler || this.willSendPaidMedia()) {
            this.applyMediaSpoiler(params, true);
          }
        });
      });
      const topLevelItems = mediaContainer.children;
      for(let i = 1; i < topLevelItems.length; ++i) {
        const prev = topLevelItems[i - 1];
        const curr = topLevelItems[i];
        if(prev.classList.contains('popup-item') && curr.classList.contains('popup-item')) {
          curr.classList.add('popup-item-stacked');
        }
      }
      this.setUnlockPlaceholders();
    }).then(() => {
      this.onRender();
      this.onScroll();
      doubleRaf().then(() => this.afterRender());
    });
  }

  isSuggestingPost() {
    return !!this.chat?.input?.suggestedPost;
  }

  isEditing() {
    return !!this.chat?.input?.editMessage;
  }

  isEditingMediaFromAlbum() {
    return !!backend.model.message.groupedId(this.chat?.input?.editMessage);
  }

  canHaveMultipleFiles() {
    return !this.ephemeralComposer &&
      !this.isEditing() &&
      !this.isSuggestingPost() &&
      !this.gifDocument;
  }

  canShowActionsForBcr(bcr) {
    const scrollableBcr = this.scrollable.container.getBoundingClientRect();
    const approximateCenterY = bcr.bottom - 20;
    return approximateCenterY >= scrollableBcr.top && approximateCenterY <= scrollableBcr.bottom;
  }

  afterRender() {
    setTimeout(() => {
      this.canShowActions = true;
    }, 200);
    this.willAttach.sendFileDetails.forEach((params) => {
      const editResult = params.editResult;
      if(editResult?.animatedPreview) {
        const img = editResult.animatedPreview;
        const bcr = img.getBoundingClientRect();
        const left = bcr.left + bcr.width / 2;
        const top = bcr.top + bcr.height / 2;
        const width = bcr.width;
        const height = bcr.height;
        const targetBcr = params.itemDiv.getBoundingClientRect();
        const leftDiff = (targetBcr.left + targetBcr.width / 2) - left;
        const topDiff = (targetBcr.top + targetBcr.height / 2) - top;
        animateValue(0, 1, 200, (progress) => {
          img.style.transform = `translate(calc(${progress * leftDiff}px - 50%), calc(${progress * topDiff}px - 50%))`;
          img.style.width = lerp(width, targetBcr.width, progress) + 'px';
          img.style.height = lerp(height, targetBcr.height, progress) + 'px';
        }, {
          onEnd: () => {
            img.remove();
            editResult.animatedPreview = undefined;
          }
        });
      }
    });
  }

  destroy() {
    super.destroy();
    this.hideActiveActionsMenu();
  }
}

window.PopupNewMedia = PopupNewMedia;
