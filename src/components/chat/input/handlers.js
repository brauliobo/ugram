import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {toastNew} from '@components/toast';
import showScheduleSendingPopup from '@components/popups/scheduleSendingPopup';
import {IS_MOBILE} from '@environment/userAgent';
import findUpClassName from '@helpers/dom/findUpClassName';
import cancelEvent from '@helpers/dom/cancelEvent';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import PopupPeer from '@components/popups/peer';
import toggleDisability from '@helpers/dom/toggleDisability';
import PopupElement from '@components/popups';
import getEmojiEntityFromEmoji from '@lib/richTextProcessor/getEmojiEntityFromEmoji';
import mergeEntities from '@lib/richTextProcessor/mergeEntities';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import forEachReverse from '@helpers/array/forEachReverse';
import {MARKDOWN_ENTITY_KINDS} from '@lib/richTextProcessor';
import IMAGE_MIME_TYPES_SUPPORTED from '@environment/imageMimeTypesSupport';
import VIDEO_MIME_TYPES_SUPPORTED from '@environment/videoMimeTypesSupport';
import {ChatType} from '@components/chat/chatType';
import deferredPromise from '@helpers/cancellablePromise';
import idleController from '@helpers/idleController';
import {maybeClearUndoHistory, processCurrentFormatting} from '@helpers/dom/markdown';
import {applyEmoticonReplacementAtCaret} from '@helpers/dom/emoticonReplacer';
import MarkupTooltip from '@components/chat/markupTooltip';
import splitStringByLength from '@helpers/string/splitStringByLength';
import asyncThrottle from '@helpers/schedulers/asyncThrottle';
import backend from '@backend';
import {
  EntityKind,
  InputMediaKind,
  MediaKind,
  PeerStatusKind,
  ReplyHeaderKind,
  ReplyTargetKind,
  TypingActionKind
} from '@backend/model';

export const inputHandlerMethods = {
  async onAttachClick(documents, photos, videos) {
    const initialEphemeralSnapshot = this.getEphemeralSendingSnapshot();
    if(!initialEphemeralSnapshot && !this.editMessage && (await this.showSlowModeTooltipIfNeeded({
      element: this.attachMenu,
      container: this.btnSendContainer.parentElement
    }))) {
      return;
    }
    const promise = this.fileSelectionPromise = deferredPromise();
    this.fileInput.value = '';
    promise.finally(() => {
      idleController.removeEventListener('change', onIdleChange);
      if(promise !== this.fileSelectionPromise) {
        return;
      }
    });
    const onIdleChange = (idle) => {
      if(promise !== this.fileSelectionPromise) {
        promise.reject();
        return;
      }
      if(!idle) {
        setTimeout(() => {
          promise.reject();
        }, 1000);
      }
    };
    idleController.addEventListener('change', onIdleChange);
    if(documents) {
      this.fileInput.removeAttribute('accept');
      this.willAttachType = 'document';
    } else {
      const accept = [...new Set([
        ...(photos ? IMAGE_MIME_TYPES_SUPPORTED : []),
        // * .mov is selectable even when not natively playable — the send popup converts it to mp4
        ...(videos ? [...VIDEO_MIME_TYPES_SUPPORTED, 'video/quicktime'] : [])
      ])].join(', ');
      this.fileInput.setAttribute('accept', accept || '*/*');
      this.willAttachType = 'media';
    }
    this.fileSelectionEphemeralSnapshot = initialEphemeralSnapshot || this.getEphemeralSendingSnapshot();
    this.fileInput.click();
    this.onFileSelection?.(this.fileSelectionPromise);
  },

  unblockUser() {
    const toggle = this.toggleControlButtonDisability = toggleDisability([this.unblockBtn], true);
    const peerId = this.chat.peerId;
    const middleware = this.getMiddleware(() => {
      return this.chat.peerId === peerId && this.toggleControlButtonDisability === toggle;
    });
    backend.users.setBlocked({peerId, blocked: false}).then(() => {
      if(middleware()) {
        toggle();
        this.toggleControlButtonDisability = undefined;
      }
    });
  },

  startBot() {
    const {startParam} = this;
    const toggle = this.toggleControlButtonDisability = toggleDisability([this.botStartBtn], true);
    const peerId = this.chat.peerId;
    const middleware = this.getMiddleware(() => {
      return this.chat.peerId === peerId &&
        this.startParam === startParam &&
        this.toggleControlButtonDisability === toggle;
    });
    backend.bots.start({botPeerId: peerId, startParam}).then(() => {
      if(middleware()) {
        toggle();
        this.toggleControlButtonDisability = undefined;
        this.setStartParam();
      }
    });
  },

  onEmoticonsToggle(open) {
    if(!this.btnToggleEmoticons) {
      return;
    }
    this.composerControls.setEmojiOpen(open);
  },

  onEmoticonsOpen() {
    this.onEmoticonsToggle(true);
  },

  onEmoticonsClose() {
    this.onEmoticonsToggle(false);
  },

  async canSendWhenOnline() {
    const peerId = this.chat.peerId;
    if(backend.session.peekMyId() === peerId || !peerId.isUser()) {
      return false;
    }
    const user = await backend.peers.get(peerId);
    if((backend.model.peer.statusSortKey(user) ?? 0) <= 3) {
      return false;
    }
    return backend.model.peer.statusKind(user) !== PeerStatusKind.ONLINE;
  },

  async scheduleSending(callback = this.sendMessage.bind(this, true), initDate, initRepeatPeriod) {
    if(this.ephemeralComposer) {
      toastNew({langPackKey: 'Ephemeral.CantSchedule'});
      return;
    }
    const middleware = this.getMiddleware();
    const canSendWhenOnline = await this.canSendWhenOnline();
    if(!middleware()) {
      return;
    }
    showScheduleSendingPopup({
      initDate,
      canSendSilently: initDate === undefined,
      initSilent: this.sendSilent,
      onPick: (timestamp, repeatPeriod, silent) => {
        if(!middleware()) {
          return;
        }
        this.sendSilent = silent;
        this.setScheduleTimestamp(timestamp, callback, repeatPeriod);
      },
      canSendWhenOnline,
      initRepeatPeriod
    });
  },

  syncMessageInputMaxHeight() {
    this.messageInputField?.setMaxHeight(this.computeMessageInputMaxHeight());
  },

  onMessageInput(e) {
    if(
      !this.processingDraftMessage &&
      e &&
      !e.isComposing &&
      (!e.inputType || e.inputType === 'insertText' || e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') &&
      this.chat?.appSettings?.emoji?.replaceEmoticons !== false
    ) {
      const emoticonResult = applyEmoticonReplacementAtCaret(this.messageInput);
      if(emoticonResult.replaced) {
        this.messageInputField?.updateInnerHTML?.();
        this.messageInputField?.onFakeInput?.();
      }
    }
    const {value: richValue, entities: markdownEntities1, caretPos} = getRichValueWithCaret(this.messageInputField.input);
    const [value, markdownEntities] = parseMarkdown(richValue, markdownEntities1, true);
    const entities = mergeEntities(markdownEntities, parseEntities(value));
    this.updateEphemeralComposer(richValue);
    this.throttledSetMessageCountToBadgeState(richValue);
    maybeClearUndoHistory(this.messageInput);
    this.processWebPage(richValue, entities);
    const isEmpty = !richValue.trim();
    if(isEmpty) {
      if(this.lastTimeType) {
        backend.messages.setTyping({peerId: this.chat.peerId, action: backend.model.input.typingAction(TypingActionKind.CANCEL), threadId: this.chat.threadId});
      }
      MarkupTooltip.getInstance().hide();
      if(document.activeElement === this.messageInput && !IS_MOBILE) {
        setTimeout(() => {
          if(document.activeElement === this.messageInput && this.isInputEmpty()) {
            this.messageInput.textContent = '1';
            placeCaretAtEnd(this.messageInput);
            this.messageInput.textContent = '';
          }
        }, 0);
      }
    } else {
      const time = Date.now();
      if(!this.ephemeralComposer && (time - this.lastTimeType) >= 6000 && e?.isTrusted) {
        this.lastTimeType = time;
        backend.messages.setTyping({peerId: this.chat.peerId, action: backend.model.input.typingAction(TypingActionKind.TYPING), threadId: this.chat.threadId});
      }
      this.botCommands?.toggle(true);
    }
    if(this.botCommands) {
      this.updateBotCommandsToggle();
    }
    if(!this.editMsgId && !this.processingDraftMessage) {
      this.saveDraftDebounced();
    }
    this.checkAutocomplete(richValue, caretPos, entities);
    processCurrentFormatting(this.messageInput, undefined, e?.inputType);
    this.updateSendBtn();
  },

  onEmojiSelected(emoji, autocomplete, replaceText) {
    const entity = emoji.docId ? backend.model.entity.create(EntityKind.CUSTOM_EMOJI, {
      customEmojiId: emoji.docId,
      length: emoji.emoji.length,
      offset: 0
    }) : getEmojiEntityFromEmoji(emoji.emoji);
    // * inserting a custom emoji can leave the rich text identical (same character, different
    // * entity type) — clear previousQuery so checkAutocomplete re-evaluates the new entities
    this.previousQuery = undefined;
    this.insertAtCaret(emoji.emoji, entity, autocomplete, replaceText);
    return true;
  },

  async onBtnSendClick(e) {
    cancelEvent(e);
    // This click is the release of a long-press that already opened the
    // record-mode menu — swallow it so it doesn't also start a recording.
    if(this.recordingController.consumeLongPressSuppression()) {
      return;
    }
    const isInputEmpty = this.isInputEmpty();
    const hasAnyRecorder = this.recordingController.hasAnyRecorder();
    if(this.chat.type === ChatType.Stories && isInputEmpty && !this.freezedFocused && this.canForwardStory) {
      this.forwardStoryCallback?.(e);
      return;
    } else if(!hasAnyRecorder || this.recording || !isInputEmpty || this.forwarding || this.editMsgId || this.suggestedPost?.hasMedia) {
      if(this.recording) {
        this.recordingController.handleSendButtonClick();
      } else {
        this.sendMessage();
      }
    } else {
      // Empty input + not recording: match tdesktop — short click toggles
      // voice ↔ round video (with tip toast), hold starts recording.
      this.recordingController.toggleOrStartRecording();
    }
  },

  async onHelperCancel(e, force) {
    if(e) {
      cancelEvent(e);
    }
    if(this.willSendWebPage) {
      const lastUrl = this.lastUrl;
      let needReturn = false;
      if(this.helperType) {
        await this.helperFunc();
        needReturn = true;
      }
      // * restore values
      this.lastUrl = lastUrl;
      this.noWebPage = true;
      this.willSendWebPage = null;
      if(needReturn) {
        return;
      }
    }
    if(this.helperType === 'edit' && !force) {
      const message = this.editMessage;
      const draft = this.getCurrentInputAsDraft(true, {ignoreNoWebpage: true});
      const replyInfo = backend.model.message.replyHeaderKind(message) === ReplyHeaderKind.MESSAGE ?
        backend.model.message.replyInfo(message) :
        undefined;
      const messageMedia = backend.model.media.kind(message?.media) === MediaKind.WEB_PAGE ? message.media : undefined;
      const hasLargeMedia = backend.model.media.hasLargeMedia(messageMedia?.webpage);
      const originalDraft = backend.model.input.draft({
        date: draft?.date,
        message: message.message,
        entities: message.entities,
        invertMedia: backend.model.message.isInvertMedia(message) || undefined,
        media: messageMedia && backend.model.input.media({
          kind: InputMediaKind.WEB_PAGE,
          forceLargeMedia: hasLargeMedia && backend.model.media.isForceLargeMedia(messageMedia) || undefined,
          forceSmallMedia: hasLargeMedia && backend.model.media.isForceSmallMedia(messageMedia) || undefined,
          optional: true,
          url: messageMedia.webpage.url
        }),
        replyTo: replyInfo && backend.model.input.replyTarget({
          kind: ReplyTargetKind.MESSAGE,
          replyToMsgId: replyInfo.messageId
        })
      });
      if(originalDraft.entities?.length || draft?.entities?.length) {
        const canPassEntityKinds = new Set(Object.values(MARKDOWN_ENTITY_KINDS));
        const entityModel = backend.model.entity;
        if(originalDraft?.entities) {
          originalDraft.entities = originalDraft.entities.slice();
        }
        [originalDraft, draft].forEach((draftItem) => {
          if(!draftItem?.entities) {
            return;
          }
          forEachReverse(draftItem.entities, (entity, idx, arr) => {
            const entityKind = entityModel.kind(entity);
            if(!canPassEntityKinds.has(entityKind) && entityKind !== EntityKind.CUSTOM_EMOJI) {
              arr.splice(idx, 1);
            }
          });
          if(!draftItem.entities.length) {
            delete draftItem.entities;
          }
        });
      }
      if(!backend.model.dialog.draftsAreEqual(draft, originalDraft)) {
        PopupElement.createPopup(PopupPeer, 'discard-editing', {
          buttons: [{
            langKey: 'Alert.Confirm.Discard',
            callback: () => {
              this.onHelperCancel(undefined, true);
            }
          }],
          descriptionLangKey: 'Chat.Edit.Cancel.Text'
        }).show();
        return;
      }
    } else if(this.helperType === 'reply') {
      this.saveDraftDebounced();
    }
    this.clearHelper();
    this.updateSendBtn();
  },

  onHelperClick(e) {
    e && cancelEvent(e);
    if(e && !findUpClassName(e.target, 'reply')) {
      return;
    }
    let possibleBtnMenuContainer;
    if(this.helperType === 'forward') {
      possibleBtnMenuContainer = this.forwardElements?.container;
    } else if(this.helperType === 'reply') {
      this.chat.setMessageId({lastMsgId: this.replyToMsgId, pollOption: this.replyToPollOption});
      possibleBtnMenuContainer = this.replyElements?.menuContainer;
    } else if(this.helperType === 'edit') {
      this.chat.setMessageId({lastMsgId: this.editMsgId});
    } else if(this.helperType === 'suggested') {
      this.openSuggestPostPopup(this.suggestedPost);
    } else if(!this.helperType) {
      possibleBtnMenuContainer = this.webPageElements?.container;
    }
    if(IS_TOUCH_SUPPORTED && possibleBtnMenuContainer && !possibleBtnMenuContainer.classList.contains('active')) {
      this.openReplyLineMenuTouch(possibleBtnMenuContainer);
    }
  }
};

export function initChatInputHandlers(input) {
  input.onAttachClick = input.onAttachClick.bind(input);
  input.unblockUser = input.unblockUser.bind(input);
  input.startBot = input.startBot.bind(input);
  input.onEmoticonsToggle = input.onEmoticonsToggle.bind(input);
  input.onEmoticonsOpen = input.onEmoticonsOpen.bind(input);
  input.onEmoticonsClose = input.onEmoticonsClose.bind(input);
  input.canSendWhenOnline = input.canSendWhenOnline.bind(input);
  input.scheduleSending = input.scheduleSending.bind(input);
  input.syncMessageInputMaxHeight = input.syncMessageInputMaxHeight.bind(input);
  input.onMessageInput = input.onMessageInput.bind(input);
  input.onEmojiSelected = input.onEmojiSelected.bind(input);
  input.onBtnSendClick = input.onBtnSendClick.bind(input);
  input.onHelperCancel = input.onHelperCancel.bind(input);
  input.onHelperClick = input.onHelperClick.bind(input);
  input.throttledSetMessageCountToBadgeState = asyncThrottle(async(value) => {
    if(!value?.trim()) {
      input.inputState.set({messageCount: 0});
      return;
    }
    const {messageLength} = backend.session.peekLimits();
    const splitted = splitStringByLength(value, messageLength);
    input.inputState.set({messageCount: splitted.length});
  }, 120);
}
