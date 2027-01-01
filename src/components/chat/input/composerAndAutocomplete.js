import {APP_TABS} from '@lib/appImManager';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {toastNew} from '@components/toast';
import findUpClassName from '@helpers/dom/findUpClassName';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import isSendShortcutPressed from '@helpers/dom/isSendShortcutPressed';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import classifyInputKeyup from '@helpers/dom/classifyInputKeyup';
import isPlausibleEmojiQuery from '@components/chat/isPlausibleEmojiQuery';
import {putPreloader} from '@components/putPreloader';
import SetTransition from '@components/singleTransition';
import fixSafariStickyInputFocusing, {IS_STICKY_INPUT_BUGGED} from '@helpers/dom/fixSafariStickyInputFocusing';
import {getAppWindow} from '@helpers/appWindow';
import mergeEntities from '@lib/richTextProcessor/mergeEntities';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import InputFieldAnimated from '@components/inputFieldAnimated';
import RichInputHandler from '@helpers/dom/richInputHandler';
import {insertRichTextAsHTML} from '@components/inputField';
import {ChatType} from '@components/chat/chatType';
import {createMarkdownCache, handleMarkdownShortcut} from '@helpers/dom/markdown';
import mediaSizes from '@helpers/mediaSizes';
import focusInput from '@helpers/dom/focusInput';
import {
  AUTO_COMPLETE_REG_EXP,
  MESSAGE_INPUT_MAX_HEIGHT_DEFAULT,
  MESSAGE_INPUT_MAX_HEIGHT_MIN,
  MESSAGE_INPUT_MAX_HEIGHT_MOBILE,
  POSTING_NOT_ALLOWED_MAP,
  SHORT_VIEWPORT_HEIGHT,
  SHORT_VIEWPORT_RESERVED,
  resetWebPageState
} from '@components/chat/input/shared';
import backend from '@backend';
import {ChatRight, EntityKind, TypingActionKind, WebPageKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';

export const composerAndAutocompleteMethods = {
  notifyChatInputHeight() {
    const helperPx = this.helperVisible ? 48 : 0;
    this.chat.updateChatInputHeight(this.inputHeightDelta + helperPx);
  },

  computeMessageInputMaxHeight() {
    if(mediaSizes.isMobile) {
      return MESSAGE_INPUT_MAX_HEIGHT_MOBILE;
    }
    const viewportHeight = getAppWindow().innerHeight;
    if(viewportHeight <= SHORT_VIEWPORT_HEIGHT) {
      const available = viewportHeight - 2 * 16 - SHORT_VIEWPORT_RESERVED;
      return Math.max(MESSAGE_INPUT_MAX_HEIGHT_MIN, available);
    }
    return MESSAGE_INPUT_MAX_HEIGHT_DEFAULT;
  },

  attachMessageInputField() {
    const oldInputField = this.messageInputField;
    this.messageInputField = new InputFieldAnimated({
      placeholder: 'Message',
      name: 'message',
      withLinebreaks: true
    });
    const DEFAULT_INPUT_HEIGHT = 37;
    this.messageInputField.onChangeHeight = (newHeight) => {
      this.inputHeightDelta = Math.max(0, newHeight - DEFAULT_INPUT_HEIGHT);
      this.notifyChatInputHeight();
    };
    this.messageInputField.input.tabIndex = -1;
    this.messageInputField.input.classList.replace('input-field-input', 'input-message-input');
    this.messageInputField.inputFake.classList.replace('input-field-input', 'input-message-input');
    this.messageInput = this.messageInputField.input;
    this.attachMessageInputListeners();
    createMarkdownCache(this.messageInput);
    this.syncMessageInputMaxHeight();
    if(!oldInputField) {
      this.listenerSetter.add(mediaSizes)('resize', this.syncMessageInputMaxHeight);
    }
    if(IS_STICKY_INPUT_BUGGED) {
      fixSafariStickyInputFocusing(this.messageInput);
    }
    if(oldInputField) {
      oldInputField.input.replaceWith(this.messageInputField.input);
      oldInputField.placeholder.replaceWith(this.messageInputField.placeholder);
      oldInputField.inputFake.replaceWith(this.messageInputField.inputFake);
    } else {
      this.inputMessageContainer.append(
        this.messageInputField.input,
        this.messageInputField.placeholder,
        this.messageInputField.inputFake
      );
    }
  },

  passEventToInput(e) {
    if(!isSendShortcutPressed(e)) {
      return void focusInput(this.messageInput, e);
    }
    this.sendMessage();
    getAppWindow().document.addEventListener('keyup', () => {
      focusInput(this.messageInput);
    }, {once: true});
  },

  attachMessageInputListeners() {
    this.listenerSetter.add(this.messageInput)('keydown', (e) => {
      const key = e.key;
      if(isSendShortcutPressed(e)) {
        cancelEvent(e);
        this.sendMessage();
      } else if(e.ctrlKey || e.metaKey) {
        handleMarkdownShortcut(this.messageInput, e);
      } else if((key === 'PageUp' || key === 'PageDown') && !e.shiftKey) {
        e.preventDefault();
        if(key === 'PageUp') {
          const range = document.createRange();
          const sel = window.getSelection();
          range.setStart(this.messageInput.childNodes[0] || this.messageInput, 0);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        } else {
          placeCaretAtEnd(this.messageInput);
        }
      }
    });
    attachClickEvent(this.messageInput, (e) => {
      if(!this.canSendPlain()) {
        toastNew({
          langPackKey: this.chat.isTemporaryThread ? 'WaitForTopicCreation' : POSTING_NOT_ALLOWED_MAP[ChatRight.SEND_TEXT]
        });
        return;
      }
      const checkIconClick = (e, quote) => {
        const rect = quote.getBoundingClientRect();
        const ex = e.clientX;
        const ey = e.clientY;
        const elementWidth = 20;
        const elementHeight = 20;
        return ex > (rect.right - elementWidth) && ex < rect.right && ey > rect.top && ey < (rect.top + elementHeight);
      };
      const quote = findUpClassName(e.target, 'can-send-collapsed');
      if(quote && checkIconClick(e, quote)) {
        if(quote.dataset.collapsed) {
          delete quote.dataset.collapsed;
        } else {
          quote.dataset.collapsed = '1';
        }
        toastNew({langPackKey: quote.dataset.collapsed ? 'Input.Quote.Collapsed' : 'Input.Quote.Expanded'});
        return;
      }
    }, {listenerSetter: this.listenerSetter});
    if(IS_TOUCH_SUPPORTED) {
      attachClickEvent(this.messageInput, (e) => {
        if(this.emoticonsDropdown.isActive()) {
          this.emoticonsDropdown.toggle(false);
          blurActiveElement();
          cancelEvent(e);
          return;
        }
        if(!this.chat.isStandalone) {
          this.appImManager.selectTab(APP_TABS.CHAT);
        }
      }, {listenerSetter: this.listenerSetter});
    }
    this.listenerSetter.add(this.messageInput)('input', this.onMessageInput);
    this.listenerSetter.add(this.messageInput)('keyup', (e) => {
      if(classifyInputKeyup(e) !== 'caret-move') {
        return;
      }
      this.checkAutocomplete();
    });
    this.listenerSetter.add(this.messageInput)('focusin', () => {
      this.isFocused = true;
      if((this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion) &&
        this.chat.bubbles.scrollable.loadedAll.bottom) {
        backend.messages.readAllHistory(this.chat.peerId, this.chat.threadId);
      }
      this.onFocusChange?.(true);
    });
    this.listenerSetter.add(this.messageInput)('focusout', () => {
      this.isFocused = false;
      this.onFocusChange?.(false);
    });
  },

  canSendPlain() {
    return this.messageInput.isContentEditable && !this.chatInput.classList.contains('is-hidden');
  },

  isEphemeralComposerMode() {
    return this.ephemeralComposer;
  },

  getEphemeralCommandResolution(value) {
    if(!this.chat.isAnyGroup) {
      return {state: 'none'};
    }
    const full = this.chat.fullPeer();
    const botInfos = backend.model.peer.botInfos(full);
    const candidates = [];
    for(const botInfo of botInfos) {
      const botPeerId = backend.model.peer.botProfile(botInfo)?.peerId;
      if(!botPeerId || !botInfo.commands?.length) {
        continue;
      }
      const botId = botPeerId.toUserId();
      const bot = backend.peers.peek(botPeerId);
      candidates.push({
        botId,
        commands: botInfo.commands,
        username: backend.model.peer.isUser(bot) ? backend.model.peer.activeUsernames(bot)[0] : undefined,
        available: backend.model.peer.isUser(bot)
      });
    }
    return backend.model.keyboard.resolveEphemeralCommand(value, candidates);
  },

  getEphemeralCommandReceiver(value) {
    const resolution = this.getEphemeralCommandResolution(value);
    return resolution.state === 'resolved' ? resolution.receiverId : undefined;
  },

  verifyEphemeralCommand(value) {
    if(this.replyIsEphemeral) {
      return true;
    }
    const resolution = value === undefined ?
      this.ephemeralCommandResolution :
      this.getEphemeralCommandResolution(value);
    if(resolution.state === 'ambiguous') {
      toastNew({langPackKey: 'Ephemeral.CommandAmbiguous'});
      return false;
    }
    if(resolution.state === 'unavailable') {
      toastNew({langPackKey: 'Ephemeral.CommandUnavailable'});
      return false;
    }
    return true;
  },

  getEphemeralSendingParams() {
    if(!this.ephemeralComposer) {
      return;
    }
    return {
      ephemeral: true,
      ephemeralReceiverId: this.ephemeralCommandReceiverId
    };
  },

  getEphemeralSendingSnapshot() {
    const sendingParams = this.chat.getMessageSendingParams();
    if(!sendingParams.ephemeral) {
      return;
    }
    return {
      ephemeral: true,
      ephemeralReceiverId: sendingParams.ephemeralReceiverId,
      peerId: sendingParams.peerId,
      threadId: sendingParams.threadId,
      replyToMsgId: sendingParams.replyToMsgId,
      replyTo: sendingParams.replyTo,
      replyToPeerId: sendingParams.replyToPeerId,
      replyToMonoforumPeerId: sendingParams.replyToMonoforumPeerId
    };
  },

  updateEphemeralComposer(value) {
    if(value === undefined && this.messageInputField) {
      value = getRichValueWithCaret(this.messageInputField.input, true, false).value;
    }
    this.ephemeralCommandResolution = this.getEphemeralCommandResolution(value || '');
    this.ephemeralCommandReceiverId = this.ephemeralCommandResolution.state === 'resolved' ?
      this.ephemeralCommandResolution.receiverId :
      undefined;
    const ephemeralComposer = this.replyIsEphemeral ||
      this.ephemeralCommandResolution.state !== 'none';
    if(this.ephemeralComposer === ephemeralComposer) {
      return;
    }
    this.ephemeralComposer = ephemeralComposer;
    this.chatInput?.classList.toggle('is-ephemeral-composer', ephemeralComposer);
    this.btnSendContainer?.classList.toggle('is-ephemeral-composer', ephemeralComposer);
    this.replyKeyboard?.setEphemeralMode(ephemeralComposer);
    if(this.fileInput) {
      this.fileInput.multiple = !ephemeralComposer;
    }
    if(ephemeralComposer && this.lastTimeType) {
      this.lastTimeType = 0;
      backend.messages.setTyping({peerId: this.chat.peerId, action: backend.model.input.typingAction(TypingActionKind.CANCEL), threadId: this.chat.threadId});
    }
    if(ephemeralComposer && this.inlineHelper) {
      this.inlineHelper.toggle(true, true);
      this.checkInlineAutocomplete('', false);
    }
  },

  processWebPage(richValue, entities, message = this.processingDraftMessage || this.editMessage) {
    const messageMedia = message?.media;
    const invertMedia = backend.model.message.isInvertMedia(message);
    const webPageUrl = backend.model.media.isInputWebPage(messageMedia) ?
      messageMedia.url :
      messageMedia?.webpage?.url;
    const urlEntities = (!messageMedia || webPageUrl) &&
      entities.filter((e) => {
        const k = backend.model.entity.kind(e);
        return k === EntityKind.URL || k === EntityKind.TEXT_URL;
      });
    if(!urlEntities?.length) {
      if(this.lastUrl) {
        resetWebPageState(this);
        if(this.helperType) {
          this.helperFunc();
        } else {
          this.clearHelper();
        }
      }
      return;
    }
    let foundUrl = webPageUrl;
    if(!foundUrl) {
      for(const entity of urlEntities) {
        let url;
        if(backend.model.entity.kind(entity) === EntityKind.TEXT_URL) {
          url = entity.url;
        } else {
          url = richValue.slice(entity.offset, entity.offset + entity.length);
          if(!(url.includes('http://') || url.includes('https://'))) {
            continue;
          }
        }
        foundUrl = url;
        break;
      }
    }
    if(this.lastUrl === foundUrl) {
      return;
    }
    if(!foundUrl) {
      if(this.willSendWebPage) {
        this.onHelperCancel();
      }
      return;
    }
    this.lastUrl = foundUrl;
    const oldWebPage = webPageUrl;
    const promise = this.getWebPagePromise = Promise.all([
      backend.messages.getWebPage(foundUrl),
      this.chat.canSend(ChatRight.EMBED_LINKS)
    ]).then(([webPage, canEmbedLinks]) => {
      if(this.getWebPagePromise === promise) {
        this.getWebPagePromise = undefined;
      }
      if(this.lastUrl !== foundUrl) {
        return;
      }
      if(backend.model.media.webPageKind(webPage) === WebPageKind.LOADED && canEmbedLinks) {
        const newReply = this.setTopInfo({
          type: 'webpage',
          callerFunc: () => {},
          title: backend.model.media.webPageDetails(webPage).siteName || webPage.title || 'Webpage',
          subtitle: webPage.description || webPage.url || ''
        });
        this.setCurrentHover(this.webPageHover, newReply);
        delete this.noWebPage;
        this.willSendWebPage = webPage;
        if(this.webPageElements) {
          const positionElement = oldWebPage && invertMedia ? this.webPageElements.above : this.webPageElements.below;
          positionElement.checkboxField.checked = true;
          const sizeElement = oldWebPage && backend.model.media.isForceSmallMedia(messageMedia) ? this.webPageElements.smaller : this.webPageElements.larger;
          sizeElement.checkboxField.checked = true;
          const sizeGroupContainer = sizeElement.element.parentElement;
          sizeGroupContainer.classList.toggle('hide', !backend.model.media.hasLargeMedia(webPage));
        }
        this.webPageOptions = {
          optional: true,
          ...(oldWebPage ? {
            smallMedia: (oldWebPage && backend.model.media.isForceSmallMedia(messageMedia)) || undefined,
            largeMedia: (oldWebPage && backend.model.media.isForceLargeMedia(messageMedia)) || undefined
          } : {})
        };
      } else if(this.willSendWebPage) {
        this.onHelperCancel();
      }
    }).catch((err) => {
      if(this.getWebPagePromise === promise) {
        this.getWebPagePromise = undefined;
      }
      if(err?.type === 'WEBPAGE_NOT_FOUND' || err?.type === 'WEBPAGE_CURL_FAILED') {
        if(this.willSendWebPage) {
          this.onHelperCancel();
        }
        return;
      }
      throw err;
    });
  },

  insertAtCaret(insertText, insertEntity, isHelper = true, replaceText) {
    if(!this.canSendPlain()) {
      toastNew({
        langPackKey: POSTING_NOT_ALLOWED_MAP[ChatRight.SEND_TEXT]
      });
      return;
    }
    RichInputHandler.getInstance().makeFocused(this.messageInput);
    const {value: fullValue, caretPos} = getRichValueWithCaret(this.messageInput);
    const pos = caretPos >= 0 ? caretPos : fullValue.length;
    const prefix = fullValue.substr(0, pos);
    const matches = isHelper ? prefix.match(AUTO_COMPLETE_REG_EXP) : null;
    if(isHelper && caretPos !== -1) {
      const match = replaceText ?? (matches ? matches[2] : fullValue);
      const selection = document.getSelection();
      const getSelectedValue = replaceText !== undefined ?
        () => getRichValueWithCaret(selection.getRangeAt(0).cloneContents(), false, false).value :
        () => selection.toString();
      let counter = 0;
      while(getSelectedValue() !== match) {
        if(++counter >= 10000) {
          throw new Error('lolwhat');
        }
        selection.modify('extend', 'backward', 'character');
      }
    }
    insertRichTextAsHTML(this.messageInput, insertText, insertEntity ? [insertEntity] : undefined, this.chat.peerId);
  },

  getCustomEmojiSuggestionEmoticon(value, entities) {
    const emojiEntity = entities.find((entity) => backend.model.entity.kind(entity) === EntityKind.EMOJI &&
      (entity.offset + entity.length) === value.length);
    if(!emojiEntity) {
      return undefined;
    }
    const overlappingCustom = entities.some((entity) => backend.model.entity.kind(entity) === EntityKind.CUSTOM_EMOJI &&
      entity.offset === emojiEntity.offset &&
      entity.length === emojiEntity.length);
    if(overlappingCustom) {
      return undefined;
    }
    return value.slice(emojiEntity.offset);
  },

  async checkAutocomplete(value, caretPos, entities) {
    const hadValue = value !== undefined;
    if(!hadValue) {
      const r = getRichValueWithCaret(this.messageInputField.input, true, true);
      value = r.value;
      caretPos = r.caretPos;
      entities = r.entities;
    }
    if(caretPos === -1) {
      caretPos = value.length;
    }
    if(entities === undefined || !hadValue) {
      const [_value, newEntities] = parseMarkdown(value, entities, true);
      entities = mergeEntities(newEntities, parseEntities(_value));
    }
    const fullValue = value;
    value = value.slice(0, caretPos);
    if(this.previousQuery === value) {
      return;
    }
    this.previousQuery = value;
    const foundHelpers = new Set();
    const customEmojiEmoticon = this.chat.appSettings.emoji.suggest && this.getCustomEmojiSuggestionEmoticon(value, entities);
    if(customEmojiEmoticon) {
      foundHelpers.add(this.emojiHelper);
      this.emojiHelper.checkEmoticon(customEmojiEmoticon);
    }
    const matches = value.match(AUTO_COMPLETE_REG_EXP);
    if(matches) {
      const entity = entities[0];
      let query = matches[2];
      const firstChar = query[0];
      if(this.stickersHelper &&
        this.chat.appSettings.stickers.suggest !== 'none' &&
        (await this.chat.canSend(ChatRight.SEND_STICKERS)) &&
        (backend.model.entity.kind(entity) === EntityKind.EMOJI || backend.model.entity.kind(entity) === EntityKind.CUSTOM_EMOJI) &&
        entity.length === value.length &&
        !entity.offset) {
        foundHelpers.add(this.stickersHelper);
        this.stickersHelper.checkEmoticon(value);
      } else if(!foundHelpers.size && firstChar === '@') {
        const topMsgId = this.chat.threadId ? backend.model.message.serverId(this.chat.threadId) : undefined;
        const fromStart = !matches[1];
        const includeGuestBots = fromStart && this.canSendGuestChat();
        const result = this.mentionsHelper.checkQuery(
          query,
          this.chat.peerId.isUser() ? NULL_PEER_ID : this.chat.peerId,
          topMsgId,
          this.globalMentions,
          includeGuestBots
        );
        if(result) {
          foundHelpers.add(this.mentionsHelper);
        }
      } else if(!foundHelpers.size && !matches[1] && firstChar === '/') {
        const peerId = this.chat.peerId;
        if(this.commandsHelper && (await this.commandsHelper.checkQuery(query, peerId))) {
          foundHelpers.add(this.commandsHelper);
        } else if(this.quickReplyHelper) {
          const quickReplyMatches = await this.quickReplyHelper.checkQuery(query, peerId);
          if(this.previousQuery !== value || this.chat?.peerId !== peerId) {
            this.quickReplyHelper.hide();
            return;
          }
          if(quickReplyMatches) {
            foundHelpers.add(this.quickReplyHelper);
          }
        }
      } else if(!foundHelpers.size && firstChar === '#') {
        if(this.hashtagsHelper) {
          if(query.length >= 2 && this.hashtagsHelper.checkQuery(query, fullValue, undefined, caretPos)) {
            foundHelpers.add(this.hashtagsHelper);
          } else {
            this.hashtagsHelper.toggle(true);
          }
        }
      } else if(!foundHelpers.size && this.chat.appSettings.emoji.suggest) {
        query = query.replace(/^\s*/, '');
        const hasEmojiEntityAtEnd = entities.some((e) => {
          const k = backend.model.entity.kind(e);
          return (k === EntityKind.EMOJI || k === EntityKind.CUSTOM_EMOJI) &&
            (e.offset + e.length) === value.length;
        });
        if(!hasEmojiEntityAtEnd && !value.match(/^\s*:(.+):\s*$/) && !value.match(/:[;!@#$%^&*()\-=|]/) && isPlausibleEmojiQuery(query, firstChar)) {
          foundHelpers.add(this.emojiHelper);
          this.emojiHelper.checkQuery(query, firstChar);
        }
      }
    }
    let canSendInline;
    if(!this.ephemeralComposer && !foundHelpers.size) {
      canSendInline = await this.chat.canSend(ChatRight.SEND_INLINE);
    }
    const inlineResult = !this.ephemeralComposer &&
      this.checkInlineAutocomplete(value, canSendInline, foundHelpers.values().next().value);
    if(inlineResult === this.inlineHelper) {
      foundHelpers.add(this.inlineHelper);
    }
    this.autocompleteHelperController.hideOtherHelpers(foundHelpers);
    if(this.quickReplyHelper && !foundHelpers.has(this.quickReplyHelper)) {
      this.quickReplyHelper.hide();
    }
  },

  canSendGuestChat() {
    return !this.chat.isBroadcast && !this.chat.isMonoforum;
  },

  checkInlineAutocomplete(value, canSendInline, foundHelper) {
    let needPlaceholder = false;
    const setPreloaderShow = (show) => {
      if(!this.btnPreloader) {
        return;
      }
      if(show && !canSendInline) {
        show = false;
      }
      SetTransition({
        element: this.btnPreloader,
        className: 'show',
        forwards: show,
        duration: 400
      });
    };
    const allowGuestChat = this.canSendGuestChat();
    if(!foundHelper) {
      const inlineMatch = value.match(/^@([a-zA-Z\d_]{3,32})\s/);
      if(inlineMatch && !(allowGuestChat && this.knownGuestBots.has(inlineMatch[1].toLowerCase()))) {
        const username = inlineMatch[1];
        const query = value.slice(inlineMatch[0].length);
        needPlaceholder = inlineMatch[0].length === value.length;
        foundHelper = this.inlineHelper;
        if(!this.btnPreloader) {
          this.btnPreloader = this.createButtonIcon('none btn-preloader float show disable-hover', {noRipple: true});
          putPreloader(this.btnPreloader, true);
          this.inputMessageContainer.parentElement.insertBefore(this.btnPreloader, this.inputMessageContainer.nextSibling);
        } else {
          setPreloaderShow(true);
        }
        this.inlineHelper.checkQuery(this.chat.peerId, username, query, canSendInline, allowGuestChat).then(({user, renderPromise, guestChat}) => {
          if(guestChat) {
            this.knownGuestBots.add(username.toLowerCase());
            needPlaceholder = false;
            delete this.messageInput.dataset.inlinePlaceholder;
            setPreloaderShow(false);
            return;
          }
          const inlinePlaceholder = backend.model.peer.inlinePlaceholder(user);
          if(needPlaceholder && inlinePlaceholder) {
            this.messageInput.dataset.inlinePlaceholder = inlinePlaceholder;
          }
          renderPromise.then(() => {
            setPreloaderShow(false);
          });
        }).catch(() => {
          setPreloaderShow(false);
        });
      }
    }
    if(!needPlaceholder) {
      delete this.messageInput.dataset.inlinePlaceholder;
    }
    if(foundHelper !== this.inlineHelper) {
      setPreloaderShow(false);
    }
    return foundHelper;
  },

  setShrinking(value, classNames) {
    value ||= this.recording;
    SetTransition({
      element: this.chatInput,
      className: 'is-shrinking' + (classNames ? ' ' + classNames.join(' ') : ''),
      forwards: value,
      duration: 200
    });
  },

  setCanForwardStory(value) {
    this.canForwardStory = value || true;
    this.updateSendBtn();
  }
};
