import rootScope from '@lib/rootScope';
import tsNow from '@helpers/tsNow';
import appNavigationController from '@components/appNavigationController';
import I18n, {i18n} from '@lib/langPack';
import {slowModeTimer} from '@components/chat/utils';
import cancelSelection from '@helpers/dom/cancelSelection';
import isInputEmpty from '@helpers/dom/isInputEmpty';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import SetTransition from '@components/singleTransition';
import {fastRaf} from '@helpers/schedulers';
import {GENERAL_TOPIC_ID, HIDDEN_PEER_ID, REPLIES_PEER_ID, SERVICE_PEER_ID} from '@appManagers/constants';
import wrapDraft from '@components/wrappers/draft';
import {getDialog} from '@stores/dialogs';
import ChatSendAs from '@components/chat/sendAs';
import filterAsync from '@helpers/array/filterAsync';
import {hideStickersPopups} from '@components/popups/stickers';
import draftsAreEqual from '@appManagers/utils/drafts/draftsAreEqual';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import replaceContent from '@helpers/dom/replaceContent';
import getTextWidth from '@helpers/canvas/getTextWidth';
import {FontFull} from '@config/font';
import {ChatType} from '@components/chat/chatType';
import Icon from '@components/icon';
import setBadgeContent from '@helpers/setBadgeContent';
import deepEqual from '@helpers/object/deepEqual';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {isSavedDialog} from '@appManagers/utils/dialogs/isDialog';
import apiManagerProxy from '@lib/apiManagerProxy';
import assumeType from '@helpers/assumeType';
import {PEER_EXCEPTIONS, REPLY_IN_TOPIC} from '@components/chat/input/shared';

function updateUnreadCornerButton(badge, btn, isChatType, count) {
  if(!badge || !isChatType) {
    return;
  }
  const hasCount = !!count;
  setBadgeContent(badge, hasCount ? '' + count : '');
  btn.classList.toggle('is-visible', hasCount);
}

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
    if(!chat || !chat.pFlags.left || chat.pFlags.broadcast) {
      return;
    }
    if(chat.pFlags.join_request) {
      return 'request';
    }
    if(chat.pFlags.join_to_send || !threadId) {
      return 'join';
    }
  },

  async isChannelControlNeeded() {
    if(!this.joinBtn || this.chat.type !== ChatType.Chat || this.chat.peerId.isUser() || this.chat.isMonoforum) {
      return false;
    }
    if(!this.chat.peer?.pFlags?.broadcast) {
      return false;
    }
    return !(await this.chat.canSend('send_messages'));
  },

  isRepliesChat(peerId = this.chat.peerId) {
    return peerId === REPLIES_PEER_ID && this.chat.type === ChatType.Chat;
  },

  updateChannelMuteButton() {
    if(!this.channelMuteBtn) {
      return;
    }
    const peerId = this.chat.peerId;
    this.managers.appNotificationsManager.isPeerLocalMuted({peerId, respectType: false}).then((muted) => {
      if(this.chat.peerId !== peerId) {
        return;
      }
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
      (await this.chat.isStartButtonNeeded()) ||
      this.isReplyInTopicOverlayNeeded() ||
      (this.chat.peerId.isUser() && (this.chat.isUserBlocked || this.chat.isPremiumRequired)) ||
      this.getJoinButtonType() ||
      (await this.isChannelControlNeeded()) ||
      this.isRepliesChat() ||
      (this.frozenBtn && this.chat.appConfig.freeze_since_date && !(await this.chat.canSend()))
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
      await this.managers.monoforumDialogsStorage.getDialogByParent(this.chat.peerId, this.chat.monoforumThreadId) :
      (!threadId && getDialog(this.chat.peerId)) ||
      await this.managers.dialogsStorage.getAnyDialog(this.chat.peerId, threadId);
    if(isSavedDialog(dialog)) {
      return;
    }
    assumeType(dialog);
    const count = dialog?.unread_count;
    setBadgeContent(this.goDownUnreadBadge, '' + (count || ''));
    const isPeerLocalMuted = await this.managers.appNotificationsManager.isPeerLocalMuted({
      peerId: this.chat.peerId,
      respectType: true,
      threadId: this.chat.threadId
    });
    this.goDownUnreadBadge.classList.toggle('badge-gray', isPeerLocalMuted);
    const isChatType = this.chat.type === ChatType.Chat;
    updateUnreadCornerButton(
      this.goMentionUnreadBadge,
      this.goMentionBtn,
      isChatType,
      dialog?.unread_mentions_count && dialog.unread_count ? dialog.unread_mentions_count : 0
    );
    updateUnreadCornerButton(
      this.goReactionUnreadBadge,
      this.goReactionBtn,
      isChatType,
      dialog?.unread_reactions_count
    );
    updateUnreadCornerButton(
      this.goPollVoteUnreadBadge,
      this.goPollVoteBtn,
      isChatType,
      dialog?.unread_poll_votes_count
    );
  },

  getCurrentInputAsDraft(ignoreEmptyValue) {
    const {value, entities} = getRichValueWithCaret(this.messageInputField.input, true, false);
    let draft;
    if((value.length || ignoreEmptyValue) || this.replyToMsgId || this.willSendWebPage) {
      const webPage = this.willSendWebPage;
      const webPageOptions = this.webPageOptions;
      const hasLargeMedia = !!webPage?.pFlags?.has_large_media;
      const replyTo = this.getReplyTo();
      const isBotforumAllChats = this.chat.isBotforum && !this.chat.threadId;
      draft = {
        _: 'draftMessage',
        date: tsNow(true),
        message: value.trim(),
        entities: entities.length ? entities : undefined,
        pFlags: {
          no_webpage: this.noWebPage,
          invert_media: this.invertMedia || undefined
        },
        reply_to: !isBotforumAllChats && replyTo ? {
          _: 'inputReplyToMessage',
          reply_to_msg_id: replyTo.replyToMsgId,
          top_msg_id: this.chat.threadId,
          reply_to_peer_id: replyTo.replyToPeerId,
          monoforum_peer_id: replyTo.replyToMonoforumPeerId,
          poll_option: replyTo.replyToPollOption,
          ...(replyTo.replyToQuote && {
            quote_text: replyTo.replyToQuote.text,
            quote_entities: replyTo.replyToQuote.entities,
            quote_offset: replyTo.replyToQuote.offset
          })
        } : undefined,
        media: webPage ? {
          _: 'inputMediaWebPage',
          pFlags: {
            force_large_media: hasLargeMedia && webPageOptions?.largeMedia || undefined,
            force_small_media: hasLargeMedia && webPageOptions?.smallMedia || undefined,
            optional: true
          },
          url: webPage.url
        } : undefined,
        effect: this.effect()
      };
    }
    return draft;
  },

  saveDraft() {
    const isMonoforumParent = this.chat.isMonoforum && !this.chat.monoforumThreadId;
    if(!this.chat.peerId ||
      this.editMsgId ||
      PEER_EXCEPTIONS.has(this.chat.type) ||
      isMonoforumParent) {
      return;
    }
    const draft = this.getCurrentInputAsDraft();
    this.managers.appDraftsManager.syncDraft({
      peerId: this.chat.peerId,
      threadId: this.chat.threadId,
      monoforumThreadId: this.chat.monoforumThreadId,
      localDraft: draft
    });
  },

  mentionUser(peerId, isHelper) {
    Promise.resolve(this.managers.appPeersManager.getPeer(peerId)).then((peer) => {
      let str = '', entity;
      const usernames = getPeerActiveUsernames(peer);
      if(usernames[0]) {
        str = '@' + usernames[0];
        if(peer.pFlags?.bot_guestchat) {
          this.knownGuestBots.add(usernames[0].toLowerCase());
        }
      } else {
        if(peerId.isUser()) {
          str = peer.first_name || peer.last_name;
        } else {
          str = peer.title;
        }
        entity = {
          _: 'messageEntityMentionName',
          length: str.length,
          offset: 0,
          user_id: peer.id
        };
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
    if((!force && draft && !isInputEmpty(this.messageInput)) ||
      PEER_EXCEPTIONS.has(this.chat.type)) {
      return false;
    }
    if(!draft) {
      const isMonoforumParent = this.chat.isMonoforum && !this.chat.monoforumThreadId;
      draft = !isMonoforumParent ?
        await this.managers.appDraftsManager.getDraft(this.chat.peerId, this.chat.threadId || this.chat.monoforumThreadId) :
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
    const replyTo = draft.reply_to;
    const draftReplyToMsgId = replyTo?.reply_to_msg_id;
    if(draftsAreEqual(draft, currentDraft)) {
      return false;
    }
    if(fromUpdate) {
      this.clearHelper();
    }
    this.noWebPage = draft.pFlags.no_webpage;
    if(draftReplyToMsgId) {
      this.initMessageReply({
        replyToMsgId: draftReplyToMsgId,
        replyToPeerId: replyTo.reply_to_peer_id && getPeerId(replyTo.reply_to_peer_id),
        replyToQuote: replyTo.quote_text && {
          text: replyTo.quote_text,
          entities: replyTo.quote_entities,
          offset: replyTo.quote_offset
        },
        replyToPollOption: replyTo.poll_option,
        replyToMonoforumPeerId: replyTo.monoforum_peer_id && getPeerId(replyTo.monoforum_peer_id)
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
        managers: this.managers,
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
    return !!peerId &&
      peerId.isUser() &&
      peerId !== rootScope.myId &&
      peerId !== SERVICE_PEER_ID &&
      peerId !== REPLIES_PEER_ID &&
      peerId !== HIDDEN_PEER_ID &&
      this.chat?.type === ChatType.Chat;
  },

  shouldShowGiftButton(userFull, globalPrivacy) {
    if(!userFull) {
      return false;
    }
    const disallowed = userFull.disallowed_gifts?.pFlags;
    const allDisallowed = !!disallowed &&
      !!disallowed.disallow_unlimited_stargifts &&
      !!disallowed.disallow_limited_stargifts &&
      !!disallowed.disallow_unique_stargifts &&
      !!disallowed.disallow_premium_gifts &&
      !!disallowed.disallow_stargifts_from_channels;
    if(allDisallowed) {
      return false;
    }
    const ownDisplay = !!globalPrivacy?.pFlags.display_gifts_button;
    const peerDisplay = !!userFull.pFlags.display_gifts_button;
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
    const [isBot, userFull, globalPrivacy] = await Promise.all([
      this.managers.appPeersManager.isBot(peerId),
      this.managers.appProfileManager.getProfile(peerId.toUserId()),
      this.managers.appPrivacyManager.getGlobalPrivacySettings()
    ]);
    if(this.chat?.peerId !== peerId) {
      return;
    }
    this.btnSendGift.classList.toggle('hide', isBot || !this.shouldShowGiftButton(userFull, globalPrivacy));
  },

  updateBotCommands(userFull, skipAnimation) {
    const botInfo = userFull?.bot_info;
    const menuButton = botInfo?.menu_button;
    this.hasBotCommands = !!botInfo?.commands?.length;
    this.botMenuButton = menuButton?._ === 'botMenuButton' ? menuButton : undefined;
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
    canSend ??= await this.chat.canSend('send_plain');
    const {peerId, threadId, isForum, type} = this.chat;
    let key, args, inputStarsCountEl;
    if(!canSend) {
      key = 'Channel.Persmission.MessageBlock';
    } else if(threadId && !isForum && !peerId.isUser()) {
      key = 'Comment';
    } else if(apiManagerProxy.getPeer(peerId) ?
      (this.chat.isBroadcast || this.chat.isBroadcastGroup) :
      ((await this.managers.appPeersManager.isBroadcast(peerId)) ||
        (await this.managers.appPeersManager.isBroadcastGroup(peerId)))) {
      key = 'ChannelBroadcast';
    } else if(this.chat.isMonoforum && this.chat.canManageDirectMessages) {
      key = this.inputState.store.isSuggestingUneditablePostChange ?
        'ChannelDirectMessages.CantChangeSuggestedPostMessage' :
        this.chat.monoforumThreadId || this.inputState.store.isReplying ?
          'Message' :
          'ChannelDirectMessages.ChooseMessage';
    } else if(this.chat.isBotforum && !this.chat.canManageBotforumTopics && !this.chat.threadId) {
      key = 'OffThreadMessage';
    } else if((this.sendAsPeerId !== undefined && this.sendAsPeerId !== rootScope.myId) ||
      (apiManagerProxy.getPeer(peerId) ?
        this.chat.isAnonymousSending :
        (await this.managers.appMessagesManager.isAnonymousSending(peerId)))) {
      key = 'SendAnonymously';
    } else if(type === ChatType.Stories) {
      const stealthModeActiveUntilDate = this.chat.stealthMode?.active_until_date || 0;
      if(stealthModeActiveUntilDate > tsNow(true)) {
        const {element, dispose} = slowModeTimer(() => stealthModeActiveUntilDate - tsNow(true));
        key = 'Stories.StealthMode.Placeholder';
        args = [element];
        this.placeholderParamsMiddlewareHelper.get().onClean(dispose);
      } else {
        key = 'Story.ReplyPlaceholder';
      }
    } else if(isForum && type === ChatType.Chat && !threadId) {
      const topic = await this.managers.dialogsStorage.getForumTopic(peerId, GENERAL_TOPIC_ID);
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
    if(!params) {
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
      if(text) {
        this.managers.appDraftsManager.setDraft(this.chat.peerId, undefined, text, entities);
      }
      this.setDraft(undefined, false);
      if(!messageInput.innerHTML) {
        this.messageInputField.onFakeInput(undefined, true);
      }
    }
    this.updateSendBtn();
  }
};
