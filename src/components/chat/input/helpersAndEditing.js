import {toastNew} from '@components/toast';
import {albumMessageIds} from '@/ui/messages/album';
import resolveForwardMessage from '@/ui/messages/forward';
import {getTargetActionPrefs} from '@helpers/perTargetActionPrefs';
import {getForwardFlags} from '@/ugram/features/messageTools';
import PopupNewMedia from '@components/popups/newMedia';
import appNavigationController from '@components/appNavigationController';
import {IS_MOBILE} from '@environment/userAgent';
import I18n, {i18n, join} from '@lib/langPack';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import SetTransition from '@components/singleTransition';
import PeerTitle from '@components/peerTitle';
import {fastRaf} from '@helpers/schedulers';
import DropdownHover from '@helpers/dropdownHover';
import {positionMenuTrigger} from '@helpers/positionMenu';
import {getOverlayRoot} from '@helpers/appWindow';
import findUpTag from '@helpers/dom/findUpTag';
import wrapDraftText from '@lib/richTextProcessor/wrapDraftText';
import wrapMessageForReply from '@components/wrappers/messageForReply';
import contextMenuController from '@helpers/contextMenuController';
import wrapReply from '@components/wrappers/reply';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {ObjectURLScope} from '@helpers/objectUrl';
import Icon from '@components/icon';
import deepEqual from '@helpers/object/deepEqual';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {formatFullSentTime} from '@helpers/date';
import {setPeerColorToElement} from '@components/peerColors';
import appDownloadManager from '@lib/appDownloadManager';
import {getOpenMediaPayload, getSourceSize} from '@components/chat/editMessageMedia';
import pause from '@helpers/schedulers/pause';
import compareUint8Arrays from '@helpers/bytes/compareUint8Arrays';
import {appSettingsContract, resetWebPageState} from '@components/chat/input/shared';
import backend from '@backend';
import {CurrencyAmountKind, MediaKind} from '@backend/model';

export const helperAndEditingMethods = {
  async initMessageEditing(mid) {
    const message = this.chat.getMessage(mid);
    const kind = backend.model.media.kind(message.media);
    if((kind === MediaKind.PHOTO || kind === MediaKind.DOCUMENT) &&
      !backend.model.message.isScheduled(message) && backend.supports('messages.editMedia')) {
      try {
        const allowed = await backend.messages.canEditCaption(message.peerId, mid);
        if(this.chat.getMessage(mid) !== message) return;
        if(!allowed) {
          toastNew({langPackKey: 'EditMessageError'});
          return;
        }
      } catch{
        toastNew({langPackKey: 'EditMessageError'});
        return;
      }
    }
    let input = wrapDraftText(backend.model.message.text(message), {entities: message.totalEntities, wrappingForPeerId: this.chat.peerId});
    const f = async() => {
      let restoreInputLock;
      if(!this.messageInput.isContentEditable) {
        const placeholderParams = await this.getPlaceholderParams(true);
        const {contentEditable} = this.messageInput;
        this.messageInput.contentEditable = 'true';
        const prevPlaceholder = this.updateMessageInputPlaceholder(placeholderParams);
        restoreInputLock = () => {
          this.messageInput.contentEditable = contentEditable;
          if(prevPlaceholder) {
            this.updateMessageInputPlaceholder({key: prevPlaceholder.oldKey, args: prevPlaceholder.oldArgs});
          }
        };
      }
      const replyFragment = await wrapMessageForReply({message, usingMids: [backend.model.message.id(message)]});
      this.setTopInfo({
        type: 'edit',
        callerFunc: f,
        title: i18n('AccDescrEditing'),
        subtitle: replyFragment,
        input,
        message
      });
      this.editMsgId = mid;
      this.editMessage = message;
      input = undefined;
      this.restoreInputLock = restoreInputLock;
    };
    return f();
  },

  async initMessageMediaEditing(mid) {
    if(!this.chat.getMessage(mid)) {
      return;
    }
    await this.initMessageEditing(mid);
    if(this.editMsgId !== mid) {
      return;
    }
    await this.editMediaWithEditor({
      onAbort: () => {
        if(this.editMsgId === mid) {
          this.onHelperCancel(undefined, true);
        }
      }
    });
  },

  initSuggestPostChange(mid) {
    const message = this.chat.getMessage(mid);
    if(!message) {
      return;
    }
    const monoforumThreadId = backend.model.message.savedPeerId(message);
    if(!monoforumThreadId) {
      return;
    }
    const input = wrapDraftText(backend.model.message.text(message), {entities: message.totalEntities, wrappingForPeerId: this.chat.peerId});
    const suggestedPost = backend.model.message.suggestedPost(message);
    const payload = {
      stars: backend.model.payment.amountKind(suggestedPost?.price) === CurrencyAmountKind.STARS ? +suggestedPost.price.amount : undefined,
      timestamp: suggestedPost?.scheduleDate && suggestedPost.scheduleDate * 1000 > Date.now() ?
        suggestedPost.scheduleDate :
        undefined,
      changeMid: backend.model.message.id(message),
      hasMedia: !!backend.model.media.makeMessageMediaInputForSuggestedPost(message.media),
      monoforumThreadId
    };
    this.setTopInfo({
      type: 'suggested',
      callerFunc: () => {},
      title: i18n('SuggestedPosts.SuggestChanges'),
      subtitle: this.createSuggestedPostSubtitle(payload),
      input,
      message
    });
    this.suggestedPost = payload;
    const isSuggestingUneditablePostChange = !!(
      backend.model.media.kind(message.media) === MediaKind.DOCUMENT &&
      backend.model.media.isDocument(message.media.document) &&
      message.media.document.sticker
    );
    this.inputState.set({isSuggestingUneditablePostChange});
    if(isSuggestingUneditablePostChange) {
      this.openSuggestPostPopup(payload);
    }
  },

  initMessagesForward(fromPeerIdsMids) {
    const f = async() => {
      const fromPeerIds = Object.keys(fromPeerIdsMids).map((fromPeerId) => fromPeerId.toPeerId());
      const smth = new Set();
      let length = 0, messagesWithCaptionsLength = 0;
      const p = fromPeerIds.map(async(fromPeerId) => {
        const mids = fromPeerIdsMids[fromPeerId];
        const promises = mids.map(async(mid) => {
          const message = await resolveForwardMessage(fromPeerId, mid);
          const fwdFromName = backend.model.message.fwdFromName(message);
          if(fwdFromName && !backend.model.message.senderPeerId(message) && !message.fwdFromId) {
            smth.add('N' + fwdFromName);
          } else {
            smth.add('P' + backend.model.message.senderPeerId(message));
          }
          if(message.media &&
            backend.model.media.kind(message.media) !== MediaKind.WEB_PAGE &&
            backend.model.message.text(message)) {
            ++messagesWithCaptionsLength;
          }
        });
        await Promise.all(promises);
        length += mids.length;
      });
      await Promise.all(p);
      const onlyFirstName = smth.size > 2;
      const peerTitles = [...smth].map((item) => {
        const type = item[0];
        const value = item.slice(1);
        if(type === 'P') {
          const peerId = value.toPeerId();
          return peerId === backend.session.peekMyId() ? i18n('Chat.Accessory.Forward.You') : new PeerTitle({peerId, dialog: false, onlyFirstName}).element;
        }
        return onlyFirstName ? value.split(' ')[0] : value;
      });
      const {forwardElements} = this;
      const appSettings = appSettingsContract.getSnapshot();
      const ugramForward = getForwardFlags(appSettings.ugram?.messageTools.forwardMode);
      const rememberedForward = this.chat?.peerId ? getTargetActionPrefs('forward', this.chat.peerId) : null;
      const effectiveDropCaptions = rememberedForward ? Boolean(rememberedForward.dropCaptions) : Boolean(ugramForward.dropCaptions);
      const effectiveDropAuthor = rememberedForward ? (Boolean(rememberedForward.dropAuthor) || effectiveDropCaptions) : Boolean(ugramForward.dropAuthor);
      (effectiveDropCaptions ? forwardElements.hideCaption : forwardElements.showCaption).checkboxField.setValueSilently(true);
      if(rememberedForward) {
        (effectiveDropAuthor ? forwardElements.hideSender : forwardElements.showSender).checkboxField.setValueSilently(true);
      } else if(effectiveDropAuthor && this.forwardWasDroppingAuthor === undefined) {
        forwardElements.hideSender.checkboxField.setValueSilently(true);
      }
      const form = findUpTag(forwardElements.showCaption.checkboxField.label, 'FORM');
      form.classList.toggle('hide', !messagesWithCaptionsLength);
      const hideCaption = forwardElements.hideCaption.checkboxField.checked;
      if(messagesWithCaptionsLength && hideCaption) {
        forwardElements.hideSender.checkboxField.setValueSilently(true);
      } else if(!rememberedForward && this.forwardWasDroppingAuthor !== undefined) {
        (this.forwardWasDroppingAuthor ? forwardElements.hideSender : forwardElements.showSender).checkboxField.setValueSilently(true);
      }
      const titleKey = forwardElements.showSender.checkboxField.checked ? 'Chat.Accessory.Forward' : 'Chat.Accessory.Hidden';
      const title = i18n(titleKey, [length]);
      const senderTitles = document.createDocumentFragment();
      if(peerTitles.length < 3) {
        senderTitles.append(...join(peerTitles, false));
      } else {
        senderTitles.append(peerTitles[0], i18n('AndOther', [peerTitles.length - 1]));
      }
      let firstMessage, usingFullGrouped;
      if(fromPeerIds.length === 1) {
        const fromPeerId = fromPeerIds[0];
        const mids = fromPeerIdsMids[fromPeerId];
        firstMessage = await resolveForwardMessage(fromPeerId, mids[0]);
        usingFullGrouped = !!backend.model.message.groupedId(firstMessage);
        if(usingFullGrouped) {
          const groupedMids = await albumMessageIds(firstMessage);
          if(groupedMids.length !== length || groupedMids.find((mid) => !mids.includes(mid))) {
            usingFullGrouped = false;
          }
        }
      }
      const subtitleFragment = document.createDocumentFragment();
      const delimiter = ': ';
      if(usingFullGrouped || length === 1) {
        const mids = fromPeerIdsMids[fromPeerIds[0]];
        const replyFragment = await wrapMessageForReply({message: firstMessage, usingMids: mids[0].savedMusic ? undefined : mids});
        subtitleFragment.append(senderTitles, delimiter, replyFragment);
      } else {
        subtitleFragment.append(i18n('Chat.Accessory.Forward.From'), delimiter, senderTitles);
      }
      const newReply = this.setTopInfo({
        type: 'forward',
        callerFunc: f,
        title,
        subtitle: subtitleFragment
      });
      forwardElements.modifyArgs.forEach((b, idx) => {
        const text = b.textElement;
        const intl = I18n.weakMap.get(text);
        intl.args = [idx < 2 ? fromPeerIds.length : messagesWithCaptionsLength];
        intl.update();
      });
      this.setCurrentHover(this.forwardHover, newReply);
      this.forwarding = fromPeerIdsMids;
    };
    f();
  },

  getChatInputReplyToFromMessage(message, quote) {
    const result = {
      replyToMsgId: backend.model.message.id(message)
    };
    if(quote) {
      result.replyToQuote = quote;
    }
    if(backend.model.message.isRegular(message) && this.chat.isMonoforum) {
      const savedPeerId = backend.model.message.savedPeerId(message);
      if(savedPeerId) {
        result.replyToMonoforumPeerId = savedPeerId;
      }
    }
    return result;
  },

  async initMessageReply(replyTo) {
    if(deepEqual(this.getReplyTo(), replyTo)) {
      return;
    }
    let {replyToMsgId, replyToQuote, replyToPeerId, replyToPollOption} = replyTo;
    replyToPeerId ??= this.chat.peerId;
    let message = await (replyToPeerId ?
      backend.messages.get({peerId: replyToPeerId, messageId: replyToMsgId}) :
      this.chat.getMessage(replyToMsgId));
    if(backend.model.message.isEphemeral(message) && backend.model.message.isOut(message)) {
      return;
    }
    this.replyIsEphemeral = backend.model.message.isEphemeral(message);
    this.setSavedReplyToPollOption(replyToMsgId, replyToPollOption, message);
    const f = () => {
      let title, subtitle;
      if(!message) {
        title = i18n('Loading');
        backend.messages.get({peerId: replyToPeerId, messageId: replyToMsgId, fresh: true}).then((_message) => {
          if(!deepEqual(this.getReplyTo(), replyTo)) {
            return;
          }
          message = _message;
          if(!message) {
            this.clearHelper('reply');
          } else {
            if(backend.model.message.isEphemeral(message) && backend.model.message.isOut(message)) {
              this.clearHelper('reply');
              return;
            }
            this.replyIsEphemeral = backend.model.message.isEphemeral(message);
            this.setSavedReplyToPollOption(replyToMsgId, replyToPollOption, message);
            f();
          }
        });
      } else if(replyToPollOption && this.savedReplyToPollOption) {
        title = i18n('Chat.Poll.ReplyToOption');
      } else {
        const peerId = backend.model.message.senderPeerId(message);
        title = new PeerTitle({
          peerId: backend.model.message.senderPeerId(message),
          dialog: false,
          fromName: !peerId ? backend.model.message.fwdFromName(message) : undefined
        }).element;
        title = i18n(replyToQuote ? 'ReplyToQuote' : 'ReplyTo', [title]);
      }
      let quote;
      if(replyToPollOption && this.savedReplyToPollOption) {
        quote = this.savedReplyToPollOption.text;
      } else if(message) {
        quote = replyToQuote;
      }
      const newReply = this.setTopInfo({
        type: 'reply',
        callerFunc: f,
        title,
        subtitle,
        message,
        setColorPeerId: backend.model.message.senderPeerId(message),
        quote
      });
      if(this.replyIsEphemeral && newReply) {
        newReply.classList.add('is-ephemeral-reply');
        newReply.querySelector('.reply-title')?.prepend(Icon('eyecross_outline', 'reply-title-ephemeral-icon'));
      }
      this.setReplyTo(replyTo);
      this.replyElements.replyInAnother.element.classList.toggle('hide', !this.chat.bubbles.canForward(message));
      this.replyElements.doNotReply.element.classList.toggle('hide', !!replyToQuote);
      this.replyElements.doNotQuote.element.classList.toggle('hide', !replyToQuote);
      this.setCurrentHover(this.replyHover, newReply);
    };
    f();
  },

  async setSavedReplyToPollOption(msgId, option, message) {
    if(!msgId || !option || !backend.model.message.isRegular(message) || backend.model.media.kind(message?.media) !== MediaKind.POLL) {
      this.savedReplyToPollOption = undefined;
      return;
    }
    const pollOption = message.media.poll.answers.find((answer) => backend.model.poll.isPollAnswer(answer) && compareUint8Arrays(option, answer.option));
    if(!pollOption) {
      this.savedReplyToPollOption = undefined;
      return;
    }
    this.savedReplyToPollOption = {msgId, option, text: pollOption.text};
  },

  setCurrentHover(dropdownHover, newReply) {
    if(this.currentHover) {
      this.currentHover.toggle(false);
    }
    this.hoverListenerSetter.removeAll();
    this.currentHover = dropdownHover;
    dropdownHover?.attachButtonListener(newReply, this.listenerSetter);
  },

  createReplyLineHover(menu) {
    const hover = new DropdownHover({element: menu});
    hover.addEventListener('open', () => {
      if(!menu.parentElement) {
        getOverlayRoot().append(menu);
      }
      this.positionReplyLineMenu(menu);
    });
    hover.addEventListener('closed', () => {
      menu.remove();
    });
    return hover;
  },

  positionReplyLineMenu(menu) {
    const trigger = this.replyElements.content?.querySelector('.reply') || this.replyElements.iconBtn;
    if(!trigger) {
      return;
    }
    positionMenuTrigger(trigger, menu, 'top-right', {top: 8, bottom: 8, left: 8, right: 8});
  },

  openReplyLineMenuTouch(menu) {
    if(!menu.parentElement) {
      getOverlayRoot().append(menu);
    }
    this.positionReplyLineMenu(menu);
    contextMenuController.openBtnMenu(menu, () => {
      setTimeout(() => {
        if(!menu.classList.contains('active')) {
          menu.remove();
        }
      }, 300);
    });
  },

  setReplyTo(replyTo) {
    const {replyToMsgId, replyToQuote, replyToPollOption, replyToPeerId, replyToStoryId, replyToMonoforumPeerId} = replyTo || {};
    this.replyToMsgId = replyToMsgId;
    this.replyToStoryId = replyToStoryId;
    this.replyToQuote = replyToQuote;
    this.replyToPollOption = replyToPollOption;
    this.replyToPeerId = replyToPeerId;
    this.replyToMonoforumPeerId = replyToMonoforumPeerId;
    if(!replyToMsgId) {
      this.replyIsEphemeral = false;
    }
    this.updateEphemeralComposer();
    this.center(true);
  },

  clearHelper(type, willHaveHelper) {
    if(this.helperType === 'edit' && type !== 'edit') {
      this.clearInput();
    }
    if(type) {
      resetWebPageState(this);
    }
    if(type !== 'reply') {
      this.setReplyTo(undefined);
      this.forwarding = undefined;
    }
    if(type !== 'suggested') {
      this.suggestedPost = undefined;
      this.btnSuggestPost.classList.toggle('hide', !this.canShowSuggestPostButton(false));
      this.inputState.set({isSuggestingUneditablePostChange: false});
    }
    this.inputState.set({
      isEditing: false,
      isSuggesting: false
    });
    this.editMsgId = this.editMessage = undefined;
    this.helperType = this.helperFunc = undefined;
    this.setCurrentHover();
    this.saveDraftDebounced();
    if(this.restoreInputLock) {
      this.restoreInputLock();
      this.restoreInputLock = undefined;
    }
    if(this.chat.container &&
      this.chat.container.classList.contains('is-helper-active') &&
      !willHaveHelper) {
      appNavigationController.removeByType('input-helper');
      this.chat.container.classList.remove('is-helper-active');
      this.helperVisible = false;
      this.notifyChatInputHeight();
      this.t();
    }
    if(!type) {
      this.inputState.set({isReplying: false});
    }
  },

  t() {
    const className = 'is-toggling-helper';
    SetTransition({
      element: this.chat.container,
      className,
      forwards: true,
      duration: 150,
      onTransitionEnd: () => {
        this.chat.container.classList.remove(className);
      }
    });
  },

  setInputValue(value, clear = true, focus = true, draftMessage) {
    value ||= '';
    if(clear) {
      this.clearInput(false, false, value);
    } else {
      this.messageInputField.setValueSilently(value);
    }
    fastRaf(() => {
      focus && placeCaretAtEnd(this.messageInput);
      this.processingDraftMessage = draftMessage;
      if(draftMessage) {
        this.setEffect(draftMessage.effect);
      }
      this.onMessageInput();
      this.processingDraftMessage = undefined;
      this.messageInput.scrollTop = this.messageInput.scrollHeight;
    });
  },

  setTopInfo({type, callerFunc, title, subtitle, setColorPeerId, input, message, quote}) {
    if(this.willSendWebPage && type === 'reply') {
      return;
    }
    if(type !== 'webpage') {
      this.clearHelper(type, true);
      this.helperType = type;
      this.helperFunc = callerFunc;
    }
    this.inputState.set({
      isEditing: type === 'edit',
      isSuggesting: type === 'suggested'
    });
    this.btnSuggestPost?.classList.toggle('hide', !this.canShowSuggestPostButton(true));
    const replyParent = this.replyElements.content;
    const oldReply = replyParent.lastElementChild.previousElementSibling;
    const haveReply = oldReply.classList.contains('reply');
    this.replyElements.iconBtn.replaceWith(this.replyElements.iconBtn = this.createButtonIcon((type === 'webpage' ? 'link' : type) + ' reply-icon', {noRipple: true}));
    const {container} = wrapReply({
      title,
      subtitle,
      setColorPeerId,
      animationGroup: this.chat.animationGroup,
      message,
      textColor: 'secondary-text-color',
      quote
    });
    setPeerColorToElement({peerId: setColorPeerId, element: replyParent});
    if(haveReply) {
      oldReply.replaceWith(container);
    } else {
      replyParent.lastElementChild.before(container);
    }
    if(!this.chat.container.classList.contains('is-helper-active')) {
      this.chat.container.classList.add('is-helper-active');
      this.helperVisible = true;
      this.notifyChatInputHeight();
      this.t();
    }
    if(!IS_MOBILE) {
      appNavigationController.pushItem(this.inputHelperNavigationItem = {
        type: 'input-helper',
        onPop: () => {
          this.onHelperCancel();
        },
        context: this.chat
      });
    }
    if(input !== undefined) {
      this.setInputValue(input);
    }
    setTimeout(() => {
      this.updateSendBtn();
    }, 0);
    this.inputState.set({isReplying: true});
    return container;
  },

  canShowSuggestPostButton(hasSuggestedHeader) {
    const canSuggest = this.chat.isMonoforum && (!!this.chat.monoforumThreadId || !this.chat.canManageDirectMessages);
    return canSuggest && !hasSuggestedHeader;
  },

  async openSuggestPostPopup(initial) {
    const {showSuggestPostPopup} = await import('@components/chat/suggestPostPopup');
    showSuggestPostPopup({
      suggestChange: !!initial?.changeMid,
      initialStars: initial?.stars,
      initialTimestamp: initial?.timestamp,
      canManageDirectMessages: this.chat.canManageDirectMessages,
      spendPurposePeerId: this.chat.peerId,
      onFinish: (payload) => {
        const message = initial?.changeMid ? this.chat.getMessage(initial.changeMid) : undefined;
        this.setTopInfo({
          type: 'suggested',
          callerFunc: () => {},
          title: i18n('SuggestedPosts.SuggestAPost'),
          subtitle: this.createSuggestedPostSubtitle(payload),
          message
        });
        this.suggestedPost = {...initial, ...payload};
        if(this.inputState.store.isSuggestingUneditablePostChange) {
          this.sendMessage();
        }
      }
    });
  },

  createSuggestedPostSubtitle(payload) {
    if(!payload.stars && !payload.timestamp) {
      return payload.changeMid ?
        i18n('SuggestedPosts.SuggestedAPostTopInfoSubtitle.NoConditionsChange') :
        i18n('SuggestedPosts.SuggestedAPostTopInfoSubtitle.NoConditions');
    }
    const element = document.createElement('div');
    element.classList.add('suggested-post-subtitle');
    if(payload.stars) {
      const span = document.createElement('span');
      span.append(i18n('Stars', [numberThousandSplitterForStars(payload.stars)]));
      element.append(span);
    }
    if(payload.timestamp) {
      const span = document.createElement('span');
      span.append(wrapEmojiText('📅'), ' ', formatFullSentTime(payload.timestamp));
      element.append(span);
    }
    return element;
  },

  async tryGetEditMediaElementFromChat() {
    const groupedId = backend.model.message.groupedId(this.editMessage);
    const groupedMessages = groupedId ? await backend.messages.getAlbum(groupedId) : undefined;
    const mainMessage = groupedId ? backend.model.message.mainGrouped(groupedMessages) : this.editMessage;
    const mainMessageMid = backend.model.message.id(mainMessage);
    if(!mainMessage) {
      return;
    }
    const bubble = this.chat.bubbles.getBubble(mainMessage.peerId, mainMessageMid);
    if(!bubble) {
      return;
    }
    const mediaSelectors = ['.media-video', '.media-container-aspecter .media-photo', '.media-photo'];
    const getMedia = (element) => mediaSelectors.map((selector) => element.querySelector(selector)).filter(Boolean)[0];
    const mediaElement = groupedId ?
      getMedia(bubble.querySelector(`.grouped-item[data-mid="${backend.model.message.id(this.editMessage)}"]`)) :
      getMedia(bubble);
    if(!(mediaElement instanceof HTMLImageElement || mediaElement instanceof HTMLVideoElement)) {
      return;
    }
    const bcr = mediaElement.getBoundingClientRect();
    if(!bcr.width || !bcr.height) {
      return;
    }
    const bubblesBcr = this.chat.bubbles.container.getBoundingClientRect();
    if(bcr.top < bubblesBcr.top || bcr.bottom > bubblesBcr.bottom) {
      return;
    }
    return mediaElement;
  },

  async editMediaWithEditor({onAbort} = {}) {
    if(!this.editMessage) {
      onAbort?.();
      return;
    }
    const media = this.editMessage.media;
    const mediaElement = await this.tryGetEditMediaElementFromChat();
    const payload = getOpenMediaPayload(media);
    if(!payload) {
      onAbort?.();
      return;
    }
    const middlewareHelper = this.getMiddleware().create();
    const middleware = middlewareHelper.get();
    const objectURLs = new ObjectURLScope();
    const abortEdit = () => {
      objectURLs.dispose();
      onAbort?.();
    };
    let downloadPromise;
    let watched;
    try {
      watched = await this.watchDownloadProgress({
        getDownloadPromise: () => (downloadPromise = appDownloadManager.downloadMedia(payload.downloadOptions)),
        getResult: async() => {
          const mediaBlob = await downloadPromise;
          const mediaUrl = objectURLs.create(mediaBlob);
          let createdMediaElement;
          try {
            createdMediaElement = !mediaElement ? await payload.createCanvasSource(mediaUrl, middleware) : undefined;
          } catch(err) {
            void err;
          }
          return {mediaBlob, mediaUrl, createdMediaElement};
        },
        middleware,
        cancel: () => middlewareHelper.destroy()
      });
    } catch(error) {
      abortEdit();
      throw error;
    }
    const {result, waitBeforeCleanup} = watched;
    if(!result || !middleware()) {
      abortEdit();
      return;
    }
    const {mediaBlob, mediaUrl, createdMediaElement} = result;
    if(!mediaElement && !createdMediaElement) {
      abortEdit();
      return;
    }
    let mediaEditor;
    try {
      mediaEditor = await import('@components/mediaEditor');
    } catch(error) {
      abortEdit();
      throw error;
    }
    if(!middleware()) {
      abortEdit();
      return;
    }
    const openEditor = mediaElement ?
      mediaEditor.openMediaEditorFromMedia :
      mediaEditor.openMediaEditorFromMediaNoAnimation;
    const usedMediaElement = mediaElement || createdMediaElement;
    waitBeforeCleanup().then(() => {
      middlewareHelper.destroy();
    });
    let finished = false;
    openEditor({
      mediaSrc: mediaUrl,
      mediaType: payload.mediaType,
      getMediaBlob: () => Promise.resolve(mediaBlob),
      rect: usedMediaElement.getBoundingClientRect(),
      animatedCanvasSize: getSourceSize(usedMediaElement),
      source: usedMediaElement,
      onClose: () => {
        objectURLs.dispose();
        if(!finished) {
          onAbort?.();
        }
      },
      onEditFinish: async(editResult) => {
        finished = true;
        const popup = new PopupNewMedia(this.chat, [{
          file: new File([mediaBlob], payload.fileName, {type: mediaBlob.type}),
          editResult
        }], 'media');
        popup.show(false);
      },
      canImageResultInGIF: !this.isEditingMediaFromAlbum()
    });
  },

  async watchDownloadProgressImpl({getDownloadPromise, getResult, middleware, cancel}) {
    const minProgress = 0.1;
    let result, wasLoading = false, timeout, waitBeforeCleanup = async() => {};
    try {
      const downloadPromise = getDownloadPromise();
      middleware.onDestroy(() => {
        downloadPromise.cancel?.();
        if(!wasLoading) {
          return;
        }
        this.composerControls.setAttachmentState({
          isLoading: false,
          loadingProgress: undefined,
          onCancel: undefined
        });
      });
      downloadPromise.addNotifyListener((details) => {
        if(!middleware()) {
          return;
        }
        this.composerControls.setAttachmentState({
          loadingProgress: Math.max(minProgress, details.done / details.total) || minProgress
        });
      });
      // Late start in case the media is cached
      timeout = self.setTimeout(() => {
        wasLoading = true;
        this.composerControls.setAttachmentState({
          isLoading: true,
          loadingProgress: minProgress,
          onCancel: () => {
            cancel();
          }
        });
      }, 120);
      result = await getResult();
    } finally {
      self.clearTimeout(timeout);
      if(wasLoading) {
        this.composerControls.setAttachmentState({
          loadingProgress: 1
        });
        await pause(150);
        waitBeforeCleanup = () => pause(400);
      }
    }
    return {result, waitBeforeCleanup};
  },

  isEditingMediaFromAlbum() {
    return !!backend.model.message.groupedId(this.editMessage);
  }
};
