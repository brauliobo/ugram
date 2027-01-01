import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import showForwardPopup from '@components/popups/forward';
import {saveTargetActionPrefs} from '@helpers/perTargetActionPrefs';
import {toastNew} from '@components/toast';
import {IS_MOBILE_SAFARI} from '@environment/userAgent';
import isInputEmpty from '@helpers/dom/isInputEmpty';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import fixSafariStickyInput from '@helpers/dom/fixSafariStickyInput';
import PopupDeleteMessages from '@components/popups/deleteMessages';
import findUpTag from '@helpers/dom/findUpTag';
import copy from '@helpers/object/copy';
import PopupElement from '@components/popups';
import mergeEntities from '@lib/richTextProcessor/mergeEntities';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import {emojiFromCodePoints} from '@vendor/emoji';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {ChatType} from '@components/chat/chatType';
import Icon from '@components/icon';
import {clearMarkdownExecutions} from '@helpers/dom/markdown';
import PopupPremium from '@components/popups/premium';
import {showReplyPickerPopup} from '@components/popups/pickUser';
import accumulate from '@helpers/array/accumulate';
import splitStringByLength from '@helpers/string/splitStringByLength';
import PaidMessagesInterceptor, {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import {recordRecentHashtags} from '@components/chat/hashtagsStore';
import {PEER_EXCEPTIONS, POSTING_NOT_ALLOWED_MAP, resetWebPageState} from '@components/chat/input/shared';
import backend from '@backend';
import {BackendErrorKind, ChatRight, EntityKind, InputMediaKind} from '@backend/model';

export async function showSlowModeTooltipIfNeededImpl({peerId, element, container, sendingFew, textOverflow, emoticonsDropdown: _emoticonsDropdown}) {
  if(!peerId || peerId.isUser()) {
    return false;
  }
  const chatId = peerId.toChatId();
  const chat = await backend.peers.get(chatId.toPeerId(true));
  if(!backend.model.peer.isSlowmodeEnabled(chat)) {
    return false;
  }
  // Keep chatFull warm so appMessagesManager.slowModeQueue has accurate slow-mode timing,
  // without blocking outbound sends (messages queue automatically in FIFO order).
  Promise.resolve(backend.profile.getFull({peerId})).catch(() => {});
  void element;
  void container;
  void sendingFew;
  void textOverflow;
  void _emoticonsDropdown;
  return false;
}

export async function sendMessageWithForwardImpl(ChatInputClass, {
  sendingParams,
  inputField,
  chatType,
  forwarding,
  sendTextParams = {},
  forwardParams = {},
  slowModeParams,
  paidMessageInterceptor,
  ephemeral,
  text
}) {
  const {value, entities} = inputField ?
    getRichValueWithCaret(inputField.input, true, false) :
    text ?
      {value: text.text, entities: text.entities || []} :
      {value: '', entities: []};
  const trimmedValue = value.trim();
  if(ephemeral) {
    forwarding = undefined;
  }
  let messageCount = 0;
  if(chatType !== ChatType.Scheduled) {
    if(forwarding) {
      for(const fromPeerId in forwarding) {
        messageCount += forwarding[fromPeerId].length;
      }
    }
    const {messageLength: MAX_LENGTH} = backend.session.peekLimits();
    const textOverflow = value.length > MAX_LENGTH;
    messageCount += trimmedValue ?
      splitStringByLength(value, MAX_LENGTH).length :
      0;
    if(!ephemeral && (await ChatInputClass.showSlowModeTooltipIfNeeded({
      ...slowModeParams,
      sendingFew: messageCount > 1,
      textOverflow
    }))) {
      return false;
    }
  }
  let preparedPaymentResult;
  if(messageCount && !ephemeral) {
    const promise = paidMessageInterceptor ?
      paidMessageInterceptor.prepareStarsForPayment(messageCount) :
      PaidMessagesInterceptor.prepareStarsForPayment({peerId: sendingParams.peerId, messageCount});
    preparedPaymentResult = await promise;
  }
  if(preparedPaymentResult === PAYMENT_REJECTED) {
    return false;
  }
  sendingParams.confirmedPaymentResult = preparedPaymentResult;
  if(backend.supports('account.loginProtection')) {
    const forwarded = forwarding?.[backend.constants.servicePeerId];
    if(forwarded || /\d[\d-]{4}/.test(value)) {
      void backend.account.invalidateSharedCodes({text: value, forwarded});
    }
  }
  if(trimmedValue || sendingParams.suggestedPost?.hasMedia) {
    if(trimmedValue) {
      recordRecentHashtags(value);
    }
    backend.messages.sendText({
      ...sendTextParams,
      ...sendingParams,
      text: value,
      entities
    });
  }
  forwarding = copy(forwarding);
  for(const fromPeerId in forwarding) {
    const mids = forwarding[fromPeerId];
    if(mids[0]?.savedMusic) {
      backend.messages.sendSavedMusic({
        ...sendingParams,
        inputMedia: backend.model.input.media({kind: InputMediaKind.DOCUMENT, document: mids[0].savedMusic.media.document})
      });
      continue;
    }
    backend.messages.forward({
      ...forwardParams,
      ...sendingParams,
      fromPeerId: fromPeerId.toPeerId(),
      mids
    }).catch(async(err) => {
      if(backend.model.error.kind(err) === BackendErrorKind.VOICE_RESTRICTED) {
        toastNew({
          langPackKey: 'Chat.SendVoice.PrivacyError',
          langPackArguments: [await wrapPeerTitle({peerId: sendingParams.peerId})]
        });
      }
    });
  }
  return {value, messageCount};
}

export const sendingMethods = {
  getDefaultParamsForSlowModeTooltip() {
    return {
      element: this.btnSendContainer,
      peerId: this.chat.peerId
    };
  },

  showSlowModeTooltipIfNeeded(options = {}) {
    return this.constructor.showSlowModeTooltipIfNeeded({
      ...this.getDefaultParamsForSlowModeTooltip(),
      ...options
    });
  },

  changeForwardRecipient() {
    if(this.helperWaitingForward || !this.helperFunc) {
      return;
    }
    this.helperWaitingForward = true;
    const forwarding = copy(this.forwarding);
    const helperFunc = this.helperFunc;
    this.clearHelper();
    this.updateSendBtn();
    let selected = false;
    showForwardPopup(forwarding, () => {
      selected = true;
    }, undefined, () => {
      this.helperWaitingForward = false;
      if(!selected) {
        helperFunc();
      }
    });
  },

  async changeReplyRecipient() {
    if(this.helperWaitingReply) {
      return;
    }
    this.helperWaitingReply = true;
    const replyTo = this.getReplyTo();
    replyTo.replyToPeerId ??= this.chat.peerId;
    const helperFunc = this.helperFunc;
    this.clearHelper();
    this.updateSendBtn();
    try {
      await this.createReplyPicker(replyTo);
    } catch(err) {
      void err;
      helperFunc();
    }
    this.helperWaitingReply = false;
  },

  async createReplyPicker(replyTo) {
    const {peerId, threadId, monoforumThreadId} = await showReplyPickerPopup({
      excludeBotforums: true,
      ...(this.chat.isMonoforum ? {excludeMonoforums: true} : undefined)
    });
    this.appImManager.setInnerPeer({peerId, threadId, monoforumThreadId}).then(() => {
      replyTo.replyToMonoforumPeerId = monoforumThreadId;
      this.appImManager.chat.input.initMessageReply(replyTo);
    });
  },

  getReplyTo() {
    if(!this.replyToMsgId && !this.replyToStoryId) {
      return;
    }
    const {replyToMsgId, replyToStoryId, replyToQuote, replyToPollOption, replyToPeerId, replyToMonoforumPeerId} = this;
    return {replyToMsgId, replyToStoryId, replyToQuote, replyToPollOption, replyToPeerId, replyToMonoforumPeerId};
  },

  async clearInputImpl(canSetDraft = true, fireEvent = true, clearValue = '') {
    if(document.activeElement === this.messageInput && IS_MOBILE_SAFARI) {
      const i = document.createElement('input');
      document.body.append(i);
      fixSafariStickyInput(i);
      this.messageInputField.setValueSilently(clearValue);
      fixSafariStickyInput(this.messageInput);
      i.remove();
    } else {
      this.messageInputField.setValueSilently(clearValue);
    }
    if(!IS_TOUCH_SUPPORTED) {
      clearMarkdownExecutions(this.messageInput);
    }
    this.setEffect();
    let set = false;
    if(canSetDraft) {
      set = await this.setDraft(undefined, false);
    }
    if(!set && fireEvent) {
      this.onMessageInput();
    }
  },

  isInputEmpty() {
    return isInputEmpty(this.messageInput);
  },

  updateSendBtn() {
    let icon;
    const isInputEmpty = this.isInputEmpty();
    if(this.chat.type === ChatType.Stories && isInputEmpty && !this.freezedFocused && this.canForwardStory) {
      icon = 'forward';
    } else if(this.editMsgId) {
      icon = 'edit';
    } else if(!this.recordingController?.hasVoiceRecorder() || this.recording || !isInputEmpty || this.forwarding || this.suggestedPost?.hasMedia) {
      icon = this.chat.type === ChatType.Scheduled ? 'schedule' : 'send';
    } else {
      icon = this.recordingController.getActiveRecordingMediaType() === 'video' ? 'record-video' : 'record';
    }
    this.composerControls.setSendMode(icon);
    this.inputState.set({
      hasSendButton: icon === 'send',
      forwarding: accumulate(Object.values(this.forwarding || {}).map((messages) => messages.length), 0)
    });
    if(this.btnScheduled) {
      this.btnScheduled.classList.toggle('show', isInputEmpty && this.chat.type !== ChatType.Scheduled);
    }
    if(this.btnToggleReplyMarkup) {
      this.btnToggleReplyMarkup.classList.toggle('show', isInputEmpty && this.chat.type !== ChatType.Scheduled);
    }
    if(this.btnSendGift) {
      this.btnSendGift.classList.toggle('show', isInputEmpty);
    }
    this.onUpdateSendBtn?.(icon === 'record-video' ? 'record' : icon);
  },

  async addStarsBadge() {
    const starsBadge = this.starsBadge = document.createElement('span');
    starsBadge.classList.add('btn-send-stars-badge', 'stars-badge-base');
    const starsBadgeStars = this.starsBadgeStars = document.createElement('span');
    starsBadge.append(Icon('star', 'stars-badge-base__icon'), starsBadgeStars);
    this.btnSendContainer.append(starsBadge);
    this.inputState.set({starsBadgeInited: true});
  },

  async setStarsAmount(starsAmount) {
    const middleware = this.chat.middlewareHelper.get();
    this.inputState.set({starsAmount});
    const params = await this.getPlaceholderParams();
    if(!middleware()) {
      return;
    }
    this.updateMessageInputPlaceholder(params);
  },

  getValueAndEntities(input) {
    const {entities: apiEntities, value} = getRichValueWithCaret(input, true, false);
    const myEntities = parseEntities(value);
    const totalEntities = mergeEntities(apiEntities, myEntities);
    return {value, totalEntities};
  },

  canPaste() {
    return this.inputState.canPaste();
  },

  resetSendingFlags() {
    this.scheduleDate = undefined;
    this.scheduleRepeatPeriod = undefined;
    this.sendSilent = undefined;
  },

  onMessageSent(clearInput = true, clearReply, skipReadHistory = false) {
    if(!skipReadHistory && !PEER_EXCEPTIONS.has(this.chat.type)) {
      backend.messages.markRead({peerId: this.chat.peerId, threadId: this.chat.threadId, force: true});
    }
    this.resetSendingFlags();
    const {totalEntities} = this.getValueAndEntities(this.messageInput);
    let nextOffset = 0;
    const emojiEntities = totalEntities.filter((entity) => {
      const k = backend.model.entity.kind(entity);
      if(k === EntityKind.EMOJI || k === EntityKind.CUSTOM_EMOJI) {
        const endOffset = entity.offset + entity.length;
        return endOffset <= nextOffset ? false : (nextOffset = endOffset, true);
      }
      return false;
    });
    emojiEntities.forEach((entity) => {
      const emoji = backend.model.entity.kind(entity) === EntityKind.EMOJI ?
        {emoji: emojiFromCodePoints(entity.unicode)} :
        {docId: backend.model.media.customEmojiId(entity), emoji: ''};
      backend.stickers.pushRecentEmoji(emoji);
    });
    if(clearInput) {
      resetWebPageState(this);
      this.clearInput();
    }
    if(clearReply || clearInput) {
      this.clearHelper();
    }
    this.updateSendBtn();
    this.onMessageSent2?.();
  },

  async sendMessageImpl(force = false, ephemeralCommandReceiverId) {
    const {editMsgId, chat} = this;
    if(!editMsgId && !ephemeralCommandReceiverId && !this.verifyEphemeralCommand()) {
      return;
    }
    if(chat.type === ChatType.Scheduled && !force && !editMsgId) {
      this.scheduleSending();
      return;
    }
    const {peerId} = chat;
    const {noWebPage} = this;
    const sendingParams = {
      ...this.chat.getMessageSendingParams(),
      ...(ephemeralCommandReceiverId ? {
        ephemeral: true,
        ephemeralReceiverId: ephemeralCommandReceiverId
      } : {})
    };
    if(!editMsgId) {
      const isEphemeral = !!sendingParams.ephemeral;
      const forwardParams = this.forwarding ? {
        dropAuthor: this.forwardElements && this.forwardElements.hideSender.checkboxField.checked,
        dropCaptions: this.isDroppingCaptions()
      } : undefined;
      if(forwardParams && this.chat?.peerId) {
        saveTargetActionPrefs('forward', this.chat.peerId, {
          dropAuthor: Boolean(forwardParams.dropAuthor),
          dropCaptions: Boolean(forwardParams.dropCaptions)
        });
      }
      const result = await this.constructor.sendMessageWithForward({
        inputField: this.messageInputField,
        sendingParams,
        chatType: chat.type,
        forwarding: this.forwarding,
        forwardParams,
        sendTextParams: {
          noWebPage,
          webPage: this.getWebPagePromise ? undefined : this.willSendWebPage,
          webPageOptions: this.webPageOptions,
          invertMedia: this.willSendWebPage ? this.invertMedia : undefined,
          clearDraft: true
        },
        slowModeParams: this.getDefaultParamsForSlowModeTooltip(),
        paidMessageInterceptor: this.paidMessageInterceptor,
        ephemeral: isEphemeral
      });
      if(!result || !result.messageCount) {
        return;
      }
      if(isEphemeral) {
        this.onMessageSent(true, true, true);
      } else if(PEER_EXCEPTIONS.has(this.chat.type)) {
        this.onMessageSent(true);
      } else {
        this.onMessageSent(false, false);
      }
      if(this.suggestedPost) {
        this.clearHelper();
      }
      if(!result.value) {
        this.onMessageSent();
      }
      return;
    }
    const {value, entities} = getRichValueWithCaret(this.messageInputField.input, true, false);
    const trimmedValue = value.trim();
    const message = this.editMessage;
    if(trimmedValue || message.media) {
      if(trimmedValue) {
        recordRecentHashtags(value);
      }
      backend.messages.edit({
        peerId,
        messageId: editMsgId,
        scheduled: backend.model.message.isScheduled(message),
        text: value,
        entities,
        noWebPage,
        webPage: this.getWebPagePromise ? undefined : this.willSendWebPage,
        webPageOptions: this.webPageOptions,
        invertMedia: this.willSendWebPage ? this.invertMedia : (backend.model.message.isInvertMedia(this.editMessage) || undefined)
      });
      this.onMessageSent();
    } else {
      PopupElement.createPopup(PopupDeleteMessages, peerId, [editMsgId], chat.type);
    }
  },

  async sendMessageWithDocumentImpl({document, force = false, clearDraft = false, silent = false, target, ignoreNoPremium}) {
    if(!this.verifyEphemeralCommand()) {
      return false;
    }
    const pinnedEphemeralSendingParams = this.getEphemeralSendingSnapshot();
    document = await backend.files.getDocument(document);
    if(!document) {
      return false;
    }
    const sendingParams = {
      ...this.chat.getMessageSendingParams(),
      ...pinnedEphemeralSendingParams
    };
    const isEphemeral = !!sendingParams.ephemeral;
    const flag = document.type === 'sticker' ? ChatRight.SEND_STICKERS : (document.type === 'gif' ? ChatRight.SEND_GIFS : ChatRight.SEND_MEDIA);
    if(!isEphemeral && this.chat.peerId.isAnyChat() && !(await this.chat.canSend(flag))) {
      toastNew({langPackKey: POSTING_NOT_ALLOWED_MAP[flag]});
      return false;
    }
    if(this.chat.type === ChatType.Scheduled && !force) {
      if(isEphemeral) {
        toastNew({langPackKey: 'Ephemeral.CantSchedule'});
        return false;
      }
      this.scheduleSending(() => this.sendMessageWithDocument({document, force: true, clearDraft, silent: this.sendSilent, target}));
      return false;
    }
    if(document.sticker && backend.model.media.stickerEffectThumb(document) && !backend.session.peekPremium() && !ignoreNoPremium) {
      PopupPremium.show({feature: 'premium_stickers'});
      return false;
    }
    if(!isEphemeral && (await this.showSlowModeTooltipIfNeeded({
      peerId: this.chat.peerId,
      element: target,
      container: this.btnSendContainer.parentElement
    }))) {
      return false;
    }
    if(!isEphemeral) {
      const preparedPaymentResult = await this.paidMessageInterceptor.prepareStarsForPayment(1);
      if(preparedPaymentResult === PAYMENT_REJECTED) {
        return;
      }
      sendingParams.confirmedPaymentResult = preparedPaymentResult;
    }
    backend.messages.sendMedia({
      ...sendingParams,
      files: [{file: document}],
      isMedia: true,
      clearDraft,
      silent
    });
    this.onMessageSent(clearDraft, true, isEphemeral);
    if(document.type === 'sticker') {
      backend.stickers.setRecentSaved({documentId: document.id, saved: true});
    } else if(document.type === 'gif') {
      backend.gifs.addRecent(document.id);
    }
    return true;
  },

  canToggleHideAuthor() {
    const {forwardElements} = this;
    if(!forwardElements) {
      return false;
    }
    const hideCaptionCheckboxField = forwardElements.hideCaption.checkboxField;
    return !hideCaptionCheckboxField.checked ||
      findUpTag(hideCaptionCheckboxField.label, 'FORM').classList.contains('hide');
  },

  isDroppingCaptions() {
    return !this.canToggleHideAuthor();
  }
};
