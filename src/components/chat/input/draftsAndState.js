import tsNow from '@helpers/tsNow';
import appNavigationController from '@components/appNavigationController';
import I18n, {i18n} from '@lib/langPack';
import {slowModeTimer} from '@components/chat/utils';
import cancelSelection from '@helpers/dom/cancelSelection';
import isInputEmpty from '@helpers/dom/isInputEmpty';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import SetTransition from '@components/singleTransition';
import {fastRaf} from '@helpers/schedulers';
import wrapDraft from '@components/wrappers/draft';
import {getDialog} from '@stores/dialogs';
import ChatSendAs from '@components/chat/sendAs';
import filterAsync from '@helpers/array/filterAsync';
import {hideStickersPopups} from '@components/popups/stickers';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import replaceContent from '@helpers/dom/replaceContent';
import getTextWidth from '@helpers/canvas/getTextWidth';
import {FontFull} from '@config/font';
import {ChatType} from '@components/chat/chatType';
import Icon from '@components/icon';
import setBadgeContent from '@helpers/setBadgeContent';
import deepEqual from '@helpers/object/deepEqual';
import assumeType from '@helpers/assumeType';
import {PEER_EXCEPTIONS, REPLY_IN_TOPIC} from '@components/chat/input/shared';
import backend from '@backend';
import {ChatRight, EntityKind, InputMediaKind, ReplyTargetKind, SpecialPeerKind} from '@backend/model';
import {GENERAL_TOPIC_ID} from '@backend/constants';

function updateUnreadCornerButton(badge, btn, isChatType, count) {
  if(!badge || !isChatType) {
    return;
  }
  const hasCount = !!count;
  setBadgeContent(badge, hasCount ? '' + count : '');
  btn.classList.toggle('is-visible', hasCount);
}

const restrictedPlaceholder = {key: 'Channel.Persmission.MessageBlock'};

export const draftAndStateMethods = {
  _center(neededFakeContainer, animate) {
    if(!neededFakeContainer && !this.inputContainer.classList.contains('is-centering')) {
      return;
    }
    if(neededFakeContainer === this.fakeWrapperTo) {
      return;
    }
    const fakeSelectionWrapper = neededFakeContainer || this.fakeWrapperTo;
    const forwards = !!neededFakeContainer;
    const oldFakeWrapperTo = this.fakeWrapperTo;
    let transform = '', borderRadius = '', needTranslateX;
    const fakeSelectionRect = fakeSelectionWrapper.getBoundingClientRect();
    const fakeRowsRect = this.fakeRowsWrapper.getBoundingClientRect();
    const widthFrom = fakeRowsRect.width;
    const widthTo = fakeSelectionRect.width;
    if(widthFrom !== widthTo) {
      const scale = widthTo / widthFrom;
      const initTranslateX = (widthFrom - widthTo) / 2;
      needTranslateX = fakeSelectionRect.left - fakeRowsRect.left - initTranslateX;
      if(forwards) {
        transform = `translateX(${needTranslateX}px) scaleX(${scale})`;
        if(scale < 1) {
          const br = 16;
          borderRadius = '' + (br + br * (1 - scale)) + 'px';
        }
      }
    }
    this.fakeWrapperTo = neededFakeContainer;
    const duration = animate ? 200 : 0;
    SetTransition({
      element: this.inputContainer,
      className: 'is-centering',
      forwards,
      duration
    });
    SetTransition({
      element: this.rowsWrapperWrapper,
      className: 'is-centering-to-control',
      forwards: !!(forwards && neededFakeContainer && neededFakeContainer.classList.contains('chat-input-control')),
      duration
    });
    this.rowsWrapper.style.transform = transform;
    this.rowsWrapper.style.borderRadius = borderRadius;
    return {
      transform,
      borderRadius,
      needTranslateX: oldFakeWrapperTo && ((neededFakeContainer &&
        neededFakeContainer.classList.contains('chat-input-control') &&
        oldFakeWrapperTo === this.fakeSelectionWrapper) || oldFakeWrapperTo.classList.contains('chat-input-control')) ? needTranslateX * -0.5 : needTranslateX,
      widthFrom,
      widthTo
    };
  },

  async centerImpl(animate = false) {
    const animated = animate && !this.peerChanging;
    return this._center(await this.getNeededFakeContainer(), animated);
  },

  setStartParam(startParam) {
    if(this.startParam === startParam) {
      return;
    }
    this.startParam = startParam;
    this.center(true);
  },

  isReplyInTopicOverlayNeeded() {
    return REPLY_IN_TOPIC &&
      this.chat.isForum &&
      !this.chat.isForumTopic &&
      !this.replyToMsgId &&
      this.chat.type === ChatType.Chat;
  },

  getJoinButtonType() {
    const {peerId, threadId, isMonoforum} = this.chat;
    if(peerId.isUser() || isMonoforum) {
      return;
    }
    const chat = this.chat.peer;
    if(!chat || !backend.model.peer.isLeft(chat) || backend.model.peer.isBroadcast(chat)) {
      return;
    }
    if(!backend.supports(backend.model.peer.isChannel(chat) ? 'chats.channels' : 'chats.groups')) {
      return;
    }
    if(backend.model.peer.isJoinRequest(chat)) {
      return 'request';
    }
    if(backend.model.peer.isJoinToSend(chat) || !threadId) {
      return 'join';
    }
  },

  async isChannelControlNeeded() {
    if(!this.joinBtn || this.chat.type !== ChatType.Chat || this.chat.peerId.isUser() || this.chat.isMonoforum) {
      return false;
    }
    if(!backend.model.peer.isBroadcast(this.chat.peer)) {
      return false;
    }
    return !(await this.chat.canSend(ChatRight.SEND_MESSAGES));
  },

  isRepliesChat(peerId = this.chat.peerId) {
    return backend.model.peer.specialKind(peerId) === SpecialPeerKind.REPLIES && this.chat.type === ChatType.Chat;
  },

  updateChannelMuteButton() {
    if(!this.channelMuteBtn) {
      return;
    }
    const peerId = this.chat.peerId;
    backend.account.isPeerMuted({peerId, respectType: false}).then((muted) => {
      if(this.chat.peerId !== peerId) {
        return;
      }
      this.channelMuted = muted;
      this.channelMuteBtn.replaceChildren(i18n(muted ? 'ChatList.Context.Unmute' : 'ChatList.Context.Mute'));
    });
  },

  async getNeededFakeContainerImpl(startParam = this.startParam) {
    void startParam;
    if(this.chat.selection?.isSelecting) {
      return this.fakeSelectionWrapper;
    } else if(
      this.chat.type === ChatType.Pinned ||
      (this.chat.type === ChatType.Saved && this.chat.threadId !== this.chat.peerId) ||
      this.chat.isStartButtonNeeded() ||
      this.isReplyInTopicOverlayNeeded() ||
      (this.chat.peerId.isUser() && (this.chat.isUserBlocked || this.chat.isPremiumRequired)) ||
      this.getJoinButtonType() ||
      (await this.isChannelControlNeeded()) ||
      this.isRepliesChat() ||
      (this.frozenBtn && !!backend.session.peekFreeze() && !(await this.chat.canSend()))
    ) {
      return this.controlContainer;
    }
  },

  getReadyToSend(callback) {
    return this.chat.type === ChatType.Scheduled ? (this.scheduleSending(callback), true) : (callback(), false);
  },

  setScheduleTimestamp(timestamp, callback, repeatPeriod) {
    const middleware = this.getMiddleware();
    const minTimestamp = (Date.now() / 1000 | 0) + 10;
    if(timestamp <= minTimestamp) {
      timestamp = undefined;
    }
    this.scheduleDate = timestamp;
    this.scheduleRepeatPeriod = repeatPeriod;
    callback();
    if(this.chat.type !== ChatType.Scheduled && this.chat.type !== ChatType.Stories && timestamp) {
      setTimeout(() => {
        if(!middleware()) {
          return;
        }
        hideStickersPopups();
        this.appImManager.openScheduled(this.chat.peerId);
      }, 0);
    }
  },

  getMiddleware(...args) {
    return this.chat.bubbles.getMiddleware(...args);
  },

  async setUnreadCount() {
    if(!this.goDownUnreadBadge) {
      return;
    }
    const threadId = this.chat.type === ChatType.Discussion ? undefined : this.chat.threadId;
    const dialog = this.chat.monoforumThreadId ?
      await backend.monoforums.getDialogByParent(this.chat.peerId, this.chat.monoforumThreadId) :
      (!threadId && getDialog(this.chat.peerId)) ||
      await backend.dialogs.get({peerId: this.chat.peerId, threadId});
    if(backend.model.dialog.isSavedDialog(dialog)) {
      return;
    }
    assumeType(dialog);
    const count = backend.model.dialog.unreadCount(dialog);
    setBadgeContent(this.goDownUnreadBadge, '' + (count || ''));
    const isPeerLocalMuted = await backend.account.isPeerMuted({
      peerId: this.chat.peerId,
      respectType: true,
      threadId: this.chat.threadId
    });
    this.goDownUnreadBadge.classList.toggle('badge-gray', isPeerLocalMuted);
    const isChatType = this.chat.type === ChatType.Chat;
    const unreadMentionsCount = backend.model.dialog.unreadMentionsCount(dialog);
    updateUnreadCornerButton(
      this.goMentionUnreadBadge,
      this.goMentionBtn,
      isChatType,
      unreadMentionsCount && count ? unreadMentionsCount : 0
    );
    updateUnreadCornerButton(
      this.goReactionUnreadBadge,
      this.goReactionBtn,
      isChatType,
      backend.model.dialog.unreadReactionsCount(dialog)
    );
    updateUnreadCornerButton(
      this.goPollVoteUnreadBadge,
      this.goPollVoteBtn,
      isChatType,
      backend.model.dialog.unreadPollVotesCount(dialog)
    );
  },

  getCurrentInputAsDraft(ignoreEmptyValue, {ignoreNoWebpage = false} = {}) {
    const {value, entities} = getRichValueWithCaret(this.messageInputField.input, true, false);
    let draft;
    if((value.length || ignoreEmptyValue) || this.replyToMsgId || this.willSendWebPage) {
      const webPage = this.willSendWebPage;
      const webPageOptions = this.webPageOptions;
      const hasLargeMedia = backend.model.media.hasLargeMedia(webPage);
      const replyTo = this.getReplyTo();
      const isBotforumAllChats = this.chat.isBotforum && !this.chat.threadId;
      draft = backend.model.input.draft({
        date: tsNow(true),
        message: value.trim(),
        entities: entities.length ? entities : undefined,
        noWebpage: ignoreNoWebpage ? undefined : this.noWebPage,
        invertMedia: this.invertMedia || undefined,
        replyTo: !isBotforumAllChats && replyTo ? backend.model.input.replyTarget({
          kind: ReplyTargetKind.MESSAGE,
          replyToMsgId: replyTo.replyToMsgId,
          topMsgId: this.chat.threadId,
          replyToPeer: replyTo.replyToPeerId,
          monoforumPeer: replyTo.replyToMonoforumPeerId,
          pollOption: replyTo.replyToPollOption,
          quote: replyTo.replyToQuote
        }) : undefined,
        media: webPage ? backend.model.input.media({
          kind: InputMediaKind.WEB_PAGE,
          forceLargeMedia: hasLargeMedia && webPageOptions?.largeMedia || undefined,
          forceSmallMedia: hasLargeMedia && webPageOptions?.smallMedia || undefined,
          optional: true,
          url: webPage.url
        }) : undefined,
        effect: this.effect()
      });
    }
    return draft;
  },

  saveDraft() {
    if(!backend.supports('messages.drafts')) return;
    const isMonoforumParent = this.chat.isMonoforum && !this.chat.monoforumThreadId;
    if(!this.chat.peerId ||
      this.editMsgId ||
      PEER_EXCEPTIONS.has(this.chat.type) ||
      isMonoforumParent) {
      return;
    }
    const draft = this.getCurrentInputAsDraft();
    backend.drafts.set({
      peerId: this.chat.peerId,
      threadId: this.chat.threadId,
      monoforumThreadId: this.chat.monoforumThreadId,
      draft
    });
  },

  mentionUser(peerId, isHelper) {
    Promise.resolve(backend.peers.get(peerId)).then((peer) => {
      let str = '', entity;
      const usernames = backend.model.peer.activeUsernames(peer);
      if(usernames[0]) {
        str = '@' + usernames[0];
        if(backend.model.peer.isBotGuestChat(peer)) {
          this.knownGuestBots.add(usernames[0].toLowerCase());
        }
      } else {
        if(peerId.isUser()) {
          str = backend.model.peer.firstName(peer) || backend.model.peer.lastName(peer);
        } else {
          str = backend.model.peer.title(peer);
        }
        entity = backend.model.entity.create(EntityKind.MENTION_NAME, {
          length: str.length,
          offset: 0,
          userId: backend.model.peer.id(peer)
        });
      }
      str += ' ';
      this.insertAtCaret(str, entity, isHelper);
    });
  },

  destroy() {
    clearTimeout(this.deferredChromeTimer);
    this.deferredChromeTimer = undefined;
    this.unbindChatChrome?.();
    this.unbindChatChrome = undefined;
    this.autocompleteHelperController.destroy();
    this.quickReplyHelper?.destroy();
    this.hashtagsHelper?.destroy();
    this.placeholderParamsMiddlewareHelper.destroy();
    appNavigationController.removeItem(this.inputHelperNavigationItem);
    this.listenerSetter.removeAll();
    this.middlewareHelper.destroy();
    this.recordingController?.destroy();
    this.setCurrentHover();
    [
      this.replyElements?.menuContainer,
      this.forwardElements?.container,
      this.webPageElements?.container
    ].forEach((menu) => {
      if(menu?.parentElement?.matches('body')) {
        menu.remove();
      }
    });
  },

  cleanup(helperToo = true) {
    if(this.chat && !this.chat.peerId) {
      this.chatInput.classList.add('hide');
      this.goDownBtn.classList.add('hide');
    }
    cancelSelection();
    this.lastTimeType = 0;
    this.startParam = undefined;
    if(this.toggleControlButtonDisability) {
      this.toggleControlButtonDisability();
      this.toggleControlButtonDisability = undefined;
    }
    if(this.messageInput) {
      this.quickReplyHelper?.hide();
      this.hashtagsHelper?.toggle(true, true, true);
      this.clearInput();
      helperToo && this.clearHelper();
    }
  },

  async setDraftImpl(draft, fromUpdate = true, force = false) {
    if(!backend.supports('messages.drafts') || (!force && draft && !isInputEmpty(this.messageInput)) ||
      PEER_EXCEPTIONS.has(this.chat.type)) {
      return false;
    }
    if(!draft) {
      const isMonoforumParent = this.chat.isMonoforum && !this.chat.monoforumThreadId;
      draft = !isMonoforumParent ?
        await backend.drafts.get(this.chat.peerId, this.chat.threadId || this.chat.monoforumThreadId) :
        undefined;
      if(!draft) {
        if(force) {
          if(this.chat.container.classList.contains('is-helper-active')) {
            this.t();
          }
          this.messageInputField.inputFake.textContent = '';
          this.messageInputField.onFakeInput(false);
          (this.chat.bubbles.messagesQueuePromise || Promise.resolve()).then(() => {
            fastRaf(() => {
              this.onMessageSent(true, undefined, true);
            });
          });
        } else if(fromUpdate && !this.saveDraftDebounced.isDebounced()) {
          this.clearInput();
          this.clearHelper();
        }
        return fromUpdate;
      }
    }
    const wrappedDraft = wrapDraft(draft, {wrappingForPeerId: this.chat.peerId});
    const currentDraft = this.getCurrentInputAsDraft();
    const replyInfo = backend.model.message.replyInfo(draft);
    const draftReplyToMsgId = replyInfo?.messageId;
    if(backend.model.dialog.draftsAreEqual(draft, currentDraft)) {
      return false;
    }
    if(fromUpdate) {
      this.clearHelper();
    }
    this.noWebPage = backend.model.dialog.isDraftNoWebpage(draft) || undefined;
    if(draftReplyToMsgId) {
      this.initMessageReply({
        replyToMsgId: draftReplyToMsgId,
        replyToPeerId: replyInfo.peerId,
        replyToQuote: replyInfo.quoteText && {
          text: replyInfo.quoteText,
          entities: replyInfo.quoteEntities,
          offset: replyInfo.quoteOffset
        },
        replyToPollOption: replyInfo.pollOption,
        replyToMonoforumPeerId: replyInfo.monoforumPeerId
      });
    }
    this.setInputValue(wrappedDraft, fromUpdate, fromUpdate, draft);
    return true;
  },

  createSendAs() {
    this.sendAsPeerId = undefined;
    if(this.chat && (this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion)) {
      let firstChange = true;
      this.sendAs = new ChatSendAs({
        onReady: (container, skipAnimation) => {
          let useRafs = 0;
          if(!container.parentElement) {
            this.newMessageWrapper.prepend(container);
            useRafs = 2;
          }
          this.updateOffset('as', true, skipAnimation, useRafs);
        },
        onChange: (sendAsPeerId) => {
          this.sendAsPeerId = sendAsPeerId;
          if(firstChange) {
            firstChange = false;
            return;
          }
          this.getPlaceholderParams().then((params) => {
            this.updateMessageInputPlaceholder(params);
          });
        }
      });
    } else {
      this.sendAs = undefined;
    }
    return this.sendAs;
  },

  updateOffset(type, forwards, skipAnimation, useRafs, applySameType) {
    const prevOffset = this.hasOffset;
    const newOffset = {type, forwards};
    if(deepEqual(prevOffset, newOffset) && !applySameType) {
      return;
    }
    this.hasOffset = newOffset;
    if(type) {
      this.newMessageWrapper.dataset.offset = type;
    } else {
      delete this.newMessageWrapper.dataset.offset;
    }
    if(prevOffset?.forwards === newOffset.forwards && !applySameType) {
      return;
    }
    SetTransition({
      element: this.newMessageWrapper,
      className: 'has-offset',
      forwards,
      duration: skipAnimation ? 0 : 300,
      useRafs
    });
  },

  giftButtonBasePeerEligible(peerId) {
    if(!backend.supports('payments.gifts') || !backend.supports('privacy.rules')) return false;
    const specialKind = backend.model.peer.specialKind(peerId);
    return !!peerId &&
      peerId.isUser() &&
      peerId !== backend.session.peekMyId() &&
      specialKind !== SpecialPeerKind.SERVICE &&
      specialKind !== SpecialPeerKind.REPLIES &&
      specialKind !== SpecialPeerKind.HIDDEN_AUTHOR &&
      this.chat?.type === ChatType.Chat;
  },

  shouldShowGiftButton(userFull, globalPrivacy) {
    if(!userFull || backend.model.peer.areAllGiftsDisallowed(userFull)) {
      return false;
    }
    const ownDisplay = backend.model.privacy.isDisplayGiftsButton(globalPrivacy);
    const peerDisplay = backend.model.peer.displayGiftsButton(userFull);
    return ownDisplay || peerDisplay;
  },

  async updateGiftButtonVisibility() {
    if(!this.btnSendGift || !this.chat) {
      return;
    }
    const peerId = this.chat.peerId;
    if(!this.giftButtonBasePeerEligible(peerId)) {
      this.btnSendGift.classList.add('hide');
      return;
    }
    const [peer, userFull, globalPrivacy] = await Promise.all([
      backend.peers.get(peerId),
      backend.profile.getFull({peerId}),
      backend.privacy.getGlobalSettings()
    ]);
    const isBot = backend.model.peer.isBot(peer);
    if(this.chat?.peerId !== peerId) {
      return;
    }
    this.btnSendGift.classList.toggle('hide', isBot || !this.shouldShowGiftButton(userFull, globalPrivacy));
  },

  updateBotCommands(userFull, skipAnimation) {
    const botInfo = backend.model.peer.botInfos(userFull)[0];
    const menuButton = backend.model.peer.botProfile(botInfo)?.menuButton;
    this.hasBotCommands = !!botInfo?.commands?.length;
    this.botMenuButton = backend.model.keyboard.isBotMenuButton(menuButton) ? menuButton : undefined;
    replaceContent(this.botCommandsView, this.botMenuButton ? wrapEmojiText(this.botMenuButton.text) : '');
    this.botCommandsIcon.classList.toggle('hide', !!this.botMenuButton);
    this.botCommandsView.classList.toggle('hide', !this.botMenuButton);
    this.botCommandsToggle.classList.toggle('is-view', !!this.botMenuButton);
    this.updateBotCommandsToggle(skipAnimation);
  },

  updateBotCommandsToggle(skipAnimation) {
    const {botCommandsToggle, hasBotCommands, botMenuButton} = this;
    const isNeeded = !!(hasBotCommands || botMenuButton);
    const isInputEmpty = this.isInputEmpty();
    const show = isNeeded && (isInputEmpty || !!botMenuButton);
    if(!isNeeded) {
      if(!botCommandsToggle.parentElement) {
        return;
      }
      botCommandsToggle.remove();
    }
    const forwards = show;
    const useRafs = botCommandsToggle.parentElement ? 0 : 2;
    if(botMenuButton && isInputEmpty) {
      // padding + icon size + icon margin
      const width = getTextWidth(botMenuButton.text, FontFull) + 24 + 20 + 6;
      this.newMessageWrapper.style.setProperty('--commands-size', `${Math.ceil(width)}px`);
    } else {
      this.newMessageWrapper.style.removeProperty('--commands-size');
    }
    if(!botCommandsToggle.parentElement) {
      this.newMessageWrapper.prepend(botCommandsToggle);
    }
    this.updateOffset('commands', forwards, skipAnimation, useRafs, true);
  },

  async getPlaceholderParams(canSend) {
    this.placeholderParamsMiddlewareHelper.clean();
    canSend ??= await this.chat.canSend(ChatRight.SEND_TEXT);
    const {peerId, threadId, isForum, type} = this.chat;
    let key, args, inputStarsCountEl;
    if(!canSend) {
      return restrictedPlaceholder;
    } else if(threadId && !isForum && !peerId.isUser()) {
      key = 'Comment';
    } else if(backend.peers.peek(peerId) ?
      (this.chat.isBroadcast || this.chat.isBroadcastGroup) :
      ((peer) => backend.model.peer.isBroadcastChannel(peer) || backend.model.peer.isBroadcastGroup(peer))(await backend.peers.get(peerId))) {
      key = 'ChannelBroadcast';
    } else if(this.chat.isMonoforum && this.chat.canManageDirectMessages) {
      key = this.inputState.store.isSuggestingUneditablePostChange ?
        'ChannelDirectMessages.CantChangeSuggestedPostMessage' :
        this.chat.monoforumThreadId || this.inputState.store.isReplying ?
          'Message' :
          'ChannelDirectMessages.ChooseMessage';
    } else if(this.chat.isBotforum && !this.chat.canManageBotforumTopics && !this.chat.threadId) {
      key = 'OffThreadMessage';
    } else if((this.sendAsPeerId !== undefined && this.sendAsPeerId !== backend.session.peekMyId()) ||
      (backend.peers.peek(peerId) ?
        this.chat.isAnonymousSending :
        backend.model.peer.hasAdminRight(await backend.peers.get(peerId), ChatRight.ANONYMOUS))) {
      key = 'SendAnonymously';
    } else if(type === ChatType.Stories) {
      const stealthModeActiveUntilDate = backend.model.story.stealthMode(this.chat.stealthMode)?.activeUntil || 0;
      if(stealthModeActiveUntilDate > tsNow(true)) {
        const {element, dispose} = slowModeTimer(() => stealthModeActiveUntilDate - tsNow(true));
        key = 'Stories.StealthMode.Placeholder';
        args = [element];
        this.placeholderParamsMiddlewareHelper.get().onClean(dispose);
      } else {
        key = 'Story.ReplyPlaceholder';
      }
    } else if(isForum && type === ChatType.Chat && !threadId) {
      const topic = await backend.forums.getTopic({peerId, topicId: GENERAL_TOPIC_ID, cachedOnly: true});
      if(topic) {
        key = 'TypeMessageIn';
        args = [wrapEmojiText(topic.title)];
      } else {
        key = 'Message';
      }
    } else if(this.chat.starsAmount) {
      key = 'PaidMessages.MessageForStars';
      const starsElement = document.createElement('span');
      const span = inputStarsCountEl = document.createElement('span');
      starsElement.append(Icon('star', 'input-message-placeholder-stars'), span);
      args = [starsElement];
    } else {
      key = 'Message';
    }
    return {key, args, inputStarsCountEl};
  },

  updateMessageInputPlaceholder(params) {
    if(!params || !this.messageInputField) {
      return;
    }
    const {key, args = [], inputStarsCountEl} = params;
    const i = I18n.weakMap.get(this.messageInputField.placeholder);
    if(!i) {
      return;
    }
    const oldKey = i.key;
    const oldArgs = i.args;
    i.compareAndUpdateBool({key, args}) &&
      this.inputState.set({inputStarsCountEl});
    return {oldKey, oldArgs};
  },

  filterAttachMenuButtons() {
    if(!this.attachMenuButtons) {
      return;
    }
    return filterAsync(this.attachMenuButtons, (button) => {
      return button.verify ? button.verify() : true;
    });
  },

  updateMessageInput(canSend, canSendPlain, placeholderParams, text, entities) {
    if(!canSendPlain) placeholderParams = restrictedPlaceholder;
    const {chatInput, messageInput} = this;
    const isHidden = chatInput.classList.contains('is-hidden');
    const willBeHidden = !canSend;
    if(isHidden !== willBeHidden) {
      chatInput.classList.add('no-transition');
      chatInput.classList.toggle('is-hidden', !canSend);
      void chatInput.offsetLeft; // reflow
      chatInput.classList.remove('no-transition');
    }
    const isEditingAndLocked = canSend && !canSendPlain && this.restoreInputLock;
    !isEditingAndLocked && placeholderParams && this.updateMessageInputPlaceholder(placeholderParams);
    if(isEditingAndLocked) {
      this.restoreInputLock = () => {
        placeholderParams && this.updateMessageInputPlaceholder(placeholderParams);
        this.messageInput.contentEditable = 'false';
      };
    } else if(!canSend || !canSendPlain) {
      messageInput.contentEditable = 'false';
      if(!canSendPlain) {
        this.messageInputField.onFakeInput(undefined, true);
      }
    } else {
      this.restoreInputLock = undefined;
      messageInput.contentEditable = 'true';
      if(text && backend.supports('messages.drafts')) {
        backend.drafts.set({peerId: this.chat.peerId, text, entities});
      }
      this.setDraft(undefined, false);
      if(!messageInput.innerHTML) {
        this.messageInputField.onFakeInput(undefined, true);
      }
    }
    this.updateSendBtn();
  }
};
