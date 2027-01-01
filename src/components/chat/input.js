import emoticonsDropdown from '@components/emoticonsDropdown';
import ListenerSetter from '@helpers/listenerSetter';
import {i18n} from '@lib/langPack';
import callbackify from '@helpers/callbackify';
import {bindChatChrome, createCoalescedCallback, readChatChromeSnapshot} from '@components/chat/chatChrome';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {ChatType} from '@components/chat/chatType';
import deepEqual from '@helpers/object/deepEqual';
import PaidMessagesInterceptor from '@components/chat/paidMessagesInterceptor';
import mountChatComposerControls from './composerControlsVue';
import {getMiddleware} from '@helpers/middleware';
import {createAutoDeleteIcon} from '@components/autoDeleteIcon';
import createChatInputState from './inputState';
import noop from '@helpers/noop';
import {
  AUTO_COMPLETE_REG_EXP,
  CLASS_NAME,
  HOT_CHAT_INPUTS,
  MESSAGE_INPUT_MAX_HEIGHT_DEFAULT,
  MESSAGE_INPUT_MAX_HEIGHT_MIN,
  MESSAGE_INPUT_MAX_HEIGHT_MOBILE,
  POSTING_NOT_ALLOWED_MAP,
  REPLY_IN_TOPIC,
  SHORT_VIEWPORT_HEIGHT,
  SHORT_VIEWPORT_RESERVED
} from '@components/chat/input/shared';
import {initChatInputHandlers, inputHandlerMethods} from '@components/chat/input/handlers';
import {constructElementMethods} from '@components/chat/input/constructElements';
import {
  chatListenerMethods,
  initPeerHelpersFinalize,
  initPeerHelpersPostControls
} from '@components/chat/input/constructPeerHelpers';
import {draftAndStateMethods} from '@components/chat/input/draftsAndState';
import {composerAndAutocompleteMethods} from '@components/chat/input/composerAndAutocomplete';
import {
  sendMessageWithForwardImpl,
  sendingMethods,
  showSlowModeTooltipIfNeededImpl
} from '@components/chat/input/sending';
import {helperAndEditingMethods} from '@components/chat/input/helpersAndEditing';
import backend from '@backend';

export {POSTING_NOT_ALLOWED_MAP};

if(import.meta.hot) {
  import.meta.hot.accept('./inputState', (newModule) => {
    if(!newModule) {
      return;
    }
    const create = newModule.default;
    HOT_CHAT_INPUTS.forEach((input) => input.reloadInputState(create));
  });
}

class ChatInput {
  constructor(chat, appImManager, className) {
    this.chat = chat;
    this.appImManager = appImManager;
    this.className = className;
    this.Class = ChatInput;
    this.inputHeightDelta = 0;
    this.helperVisible = false;
    this.lastUrl = '';
    this.lastTimeType = 0;
    this.replyElements = {};
    this.willSendWebPage = null;
    this.webPageOptions = {};
    // * lowercased usernames known to be guest bots (bot_guestchat). a leading @guestbot in the
    // * composer is a plain, sendable message, not an inline query — this cache keeps typing flicker-free
    this.knownGuestBots = new Set();
    this.replyIsEphemeral = false;
    this.ephemeralComposer = false;
    this.ephemeralCommandResolution = {state: 'none'};
    initChatInputHandlers(this);
    this.listenerSetter = new ListenerSetter();
    this.hoverListenerSetter = new ListenerSetter();
    this.middlewareHelper = getMiddleware();
    this.excludeParts = {};
    this.isFocused = false;
    this.emoticonsDropdown = emoticonsDropdown;
  }

  // Public because selection.js and appImManager.js read `chat.input.recording`.
  get recording() {
    return this.recordingController?.active ?? false;
  }

  construct() {
    const className2 = this.className;
    this.chatInput = document.createElement('div');
    this.chatInput.classList.add(CLASS_NAME, className2, 'hide');
    this.inputContainer = document.createElement('div');
    this.inputContainer.classList.add(`${CLASS_NAME}-container`, `${className2}-container`);
    this.rowsWrapperWrapper = document.createElement('div');
    this.rowsWrapperWrapper.classList.add('rows-wrapper-wrapper');
    this.rowsWrapper = document.createElement('div');
    this.rowsWrapper.classList.add(...[
      'rows-wrapper',
      `${CLASS_NAME}-wrapper`,
      `${className2}-wrapper`,
      this.chat.type !== ChatType.Stories && 'chat-rows-wrapper'
    ].filter(Boolean));
    this.rowsWrapperWrapper.append(this.rowsWrapper);
    const fakeRowsWrapper = this.fakeRowsWrapper = document.createElement('div');
    fakeRowsWrapper.classList.add('fake-wrapper', 'fake-rows-wrapper');
    const fakeSelectionWrapper = this.fakeSelectionWrapper = document.createElement('div');
    fakeSelectionWrapper.classList.add('fake-wrapper', 'fake-selection-wrapper');
    this.inputContainer.append(this.rowsWrapperWrapper, fakeRowsWrapper, fakeSelectionWrapper);
    this.chatInput.append(this.inputContainer);
    if(!this.excludeParts.downButton) {
      this.constructGoDownButton();
    }
    this.placeholderParamsMiddlewareHelper = getMiddleware();
    const c = this.controlContainer = document.createElement('div');
    c.classList.add('chat-input-control', 'chat-input-wrapper');
    this.inputContainer.append(c);
    this.paidMessageInterceptor = new PaidMessagesInterceptor(this.chat);
    this.getMiddleware().onDestroy(() => {
      this.paidMessageInterceptor.dispose();
    });
    this.inputState = createChatInputState(this);
    if(HOT_CHAT_INPUTS) {
      HOT_CHAT_INPUTS.push(this);
      this.getMiddleware()?.onDestroy(() => {
        const idx = HOT_CHAT_INPUTS.indexOf(this);
        if(idx !== -1) {
          HOT_CHAT_INPUTS.splice(idx, 1);
        }
      });
    }
  }

  constructPeerHelpers() {
    if(!this.excludeParts.reply) {
      this.constructReplyElements();
      if(!this.excludeParts.forwardOptions) {
        this.constructForwardElements();
        this.constructWebPageElements();
      }
    }
    this.composerControls = mountChatComposerControls({
      showEmoji: !this.excludeParts.emoticons,
      noRipple: this.noRipple
    });
    this.getMiddleware().onDestroy(() => this.composerControls.unmount());
    this.newMessageWrapper = this.composerControls.root;
    this.attachMenu = this.composerControls.attach;
    this.btnToggleEmoticons = this.composerControls.emoji;
    this.btnSendContainer = this.composerControls.sendContainer;
    this.btnSend = this.composerControls.send;
    initPeerHelpersPostControls(this);
    this.effect = this.composerControls.getSelectedEffect;
    this.setEffect = this.composerControls.setSelectedEffect;
    initPeerHelpersFinalize(this);
  }

  finishPeerChange(options) {
    const {peerId, startParam, middleware} = options;
    this.peerChanging = true;
    this.quickReplyHelper?.hide();
    this.hashtagsHelper?.toggle(true, true, true);
    const {forwardElements, btnScheduled, replyKeyboard, sendMenu, goDownBtn, chatInput, botCommandsToggle, attachMenu} = this;
    const previousSendAs = this.sendAs;
    const sendAs = this.createSendAs();
    const filteredAttachMenuButtons = this.filterAttachMenuButtons();
    sendAs && (sendAs.setPeerId(peerId), sendAs.updateManual(true));
    this.swrInputExtras = {
      canManageAutoDelete: false,
      neededFakeContainer: undefined,
      peerTitleShort: '',
      placeholderParams: undefined
    };
    let didInitialApply = false;
    let lastJoinKey;
    let lastMuteKey;
    let lastPinnedKey;
    let lastAutoDeletePeriod;
    let lastBotUserFull;
    let lastUpdateInput;
    let lastCenteredFakeContainer;
    let lastStarsAmount;
    let lastInputState;
    let lastSendMenuIsPaid;
    const apply = () => {
      const isInitialApply = !didInitialApply;
      const snapshot = readChatChromeSnapshot(peerId, {getAppConfig: () => this.chat?.appConfig || {}});
      const extras = this.swrInputExtras || {};
      const isBroadcast = snapshot.isBroadcast;
      const isBroadcastGroup = snapshot.isBroadcastGroup;
      const canPinMessage = snapshot.canPinMessage;
      const isBot = snapshot.isBot;
      const canSend = snapshot.canSend;
      const canSendPlain = snapshot.canSendPlain;
      const neededFakeContainer = extras.neededFakeContainer;
      const ackedPeerFull = {result: snapshot.fullPeer};
      const ackedScheduledMids = btnScheduled && !this.chat.threadId ? {result: snapshot.scheduledMids || []} : undefined;
      const peerTitleShort = extras.peerTitleShort ||
        (snapshot.peer && ((backend.model.peer.isUser(snapshot.peer) ?
          backend.model.peer.firstName(snapshot.peer) :
          backend.model.peer.title(snapshot.peer)) || '')) ||
        '';
      const isPremiumRequired = this.chat.isPremiumRequired;
      const appConfig = snapshot.appConfig;
      const autoDeletePeriod = {result: snapshot.autoDeletePeriod};
      const canManageAutoDelete = extras.canManageAutoDelete;
      const peerMuted = snapshot.peerMuted;
      const ackedGlobalPrivacy = {result: snapshot.globalPrivacy};
      const placeholderParams = extras.placeholderParams;
      const {isMonoforum, canManageDirectMessages, monoforumThreadId} = this.chat;
      chatInput.classList.toggle('hide', this.chat.noInput);
      if(goDownBtn) {
        goDownBtn.classList.toggle('is-broadcast', isBroadcast);
        goDownBtn.classList.remove('hide');
      }
      if(this.goDownUnreadBadge && isInitialApply) {
        this.setUnreadCount();
      }
      if(this.chat?.type === ChatType.Pinned) {
        chatInput.classList.toggle('can-pin', canPinMessage);
      }
      if(forwardElements && isInitialApply) {
        this.forwardWasDroppingAuthor = false;
        forwardElements.showCaption.checkboxField.setValueSilently(true);
        forwardElements.showSender.checkboxField.setValueSilently(true);
      }
      if(btnScheduled && ackedScheduledMids) {
        const scheduledList = ackedScheduledMids.result;
        if(isInitialApply && (!scheduledList || scheduledList instanceof Promise)) {
          btnScheduled.classList.add('hide');
        }
        callbackify(scheduledList, (mids) => {
          if(!middleware() || !mids) {
            return;
          }
          btnScheduled.classList.toggle('hide', !mids.length);
        });
      }
      if(this.newMessageWrapper && isInitialApply) {
        this.updateOffset(null, false, true);
      }
      if(botCommandsToggle) {
        if(isInitialApply) {
          this.hasBotCommands = undefined;
          this.botMenuButton = undefined;
          this.botCommands.toggle(true, undefined, true);
          this.updateBotCommandsToggle(true);
          botCommandsToggle.remove();
        }
        if(isBot) {
          const result = ackedPeerFull.result;
          callbackify(result, (userFull) => {
            if(!middleware() || !userFull || userFull === lastBotUserFull) {
              return;
            }
            lastBotUserFull = userFull;
            this.updateBotCommands(userFull, !(result instanceof Promise));
          });
        }
      }
      if(isInitialApply) {
        previousSendAs?.destroy();
        replyKeyboard?.setPeer(peerId);
      }
      const isPaid = !!this.chat.starsAmount;
      if(isInitialApply || isPaid !== lastSendMenuIsPaid) {
        lastSendMenuIsPaid = isPaid;
        sendMenu?.setPeerParams({peerId, isPaid});
      }
      let haveSomethingInControl = false;
      if(this.chat && this.frozenBtn) {
        const good = !haveSomethingInControl && appConfig.freeze_since_date && !canSend;
        haveSomethingInControl ||= good;
        this.frozenBtn.classList.toggle('hide', !good);
      }
      if(this.chat && this.joinBtn) {
        const type = this.getJoinButtonType();
        const channel = this.chat.peer;
        const cantPost = (isBroadcast || isBroadcastGroup) && !canSend &&
          this.chat.type === ChatType.Chat && !peerId.isUser() && !this.chat.isMonoforum;
        const showJoin = !!type || (cantPost && backend.model.peer.isLeft(channel));
        const showMute = (cantPost && !backend.model.peer.isLeft(channel)) || this.isRepliesChat(peerId);
        const good = !haveSomethingInControl && (showJoin || showMute);
        haveSomethingInControl ||= good;
        this.joinBtn.classList.toggle('hide', !(good && showJoin));
        if(good && showJoin) {
          const joinKey = type === 'request' ?
            'ChannelJoinRequest' :
            isBroadcast ? 'Chat.Subscribe' : 'ChannelJoin';
          if(joinKey !== lastJoinKey) {
            lastJoinKey = joinKey;
            this.joinBtn.replaceChildren(i18n(joinKey));
          }
        }
        this.channelMuteBtn.classList.toggle('hide', !(good && showMute));
        if(good && showMute) {
          const muteKey = peerMuted ? 'ChatList.Context.Unmute' : 'ChatList.Context.Mute';
          if(muteKey !== lastMuteKey) {
            lastMuteKey = muteKey;
            this.channelMuteBtn.replaceChildren(i18n(muteKey));
          }
        }
        this.directControlBtn.classList.toggle('hide', !(good && backend.model.peer.linkedMonoforumPeerId(channel)));
        this.giftControlBtn.classList.toggle('hide', !(good && isBroadcast));
      }
      if(this.chat && this.pinnedControlBtn) {
        const good = !haveSomethingInControl && this.chat.type === ChatType.Pinned;
        haveSomethingInControl ||= good;
        this.pinnedControlBtn.classList.toggle('hide', !good);
        const pinnedKey = canPinMessage ? 'Chat.Input.UnpinAll' : 'Chat.Pinned.DontShow';
        if(good && pinnedKey !== lastPinnedKey) {
          lastPinnedKey = pinnedKey;
          this.pinnedControlBtn.replaceChildren(i18n(pinnedKey));
        }
      }
      if(this.chat && this.openChatBtn) {
        const good = !haveSomethingInControl && this.chat.type === ChatType.Saved;
        haveSomethingInControl ||= good;
        if(good && isInitialApply) {
          const savedPeerId = this.chat.threadId;
          const peer = backend.peers.peekPeer(savedPeerId);
          const key = backend.model.peer.isBroadcast(peer) ? 'OpenChannel2' : (savedPeerId.isUser() ? (backend.model.peer.isBot(peer) ? 'BotWebViewOpenBot' : 'OpenChat') : 'OpenGroup2');
          const span = i18n(key);
          this.openChatBtn.querySelector('.i18n').replaceWith(span);
        }
        this.openChatBtn.classList.toggle('hide', !good);
      }
      if(REPLY_IN_TOPIC && this.chat) {
        const good = !haveSomethingInControl && this.chat.isForum && !this.chat.isForumTopic && this.chat.type === ChatType.Chat;
        haveSomethingInControl ||= good;
        this.replyInTopicOverlay.classList.toggle('hide', !good);
      }
      if(this.chat && this.onlyPremiumBtn) {
        const good = !haveSomethingInControl && !isBot && peerId.isUser() && isPremiumRequired;
        haveSomethingInControl ||= good;
        if(good) {
          this.onlyPremiumBtnText.compareAndUpdate({
            args: [peerTitleShort, this.onlyPremiumBtnText.args[1]]
          });
        }
        this.onlyPremiumBtn.classList.toggle('hide', !good);
      }
      if(this.chat) {
        const good = !haveSomethingInControl && !isBot && peerId.isUser();
        haveSomethingInControl ||= good;
        this.unblockBtn.classList.toggle('hide', !good);
        this.btnSuggestPost.classList.toggle('hide', !this.canShowSuggestPostButton(!!this.helperType));
        callbackify(autoDeletePeriod.result, (period) => {
          const visiblePeriod = period || 0;
          if(visiblePeriod && visiblePeriod !== lastAutoDeletePeriod) {
            this.btnAutoDeletePeriod.replaceChildren(createAutoDeleteIcon(visiblePeriod));
          }
          lastAutoDeletePeriod = visiblePeriod;
          this.btnAutoDeletePeriod.classList.toggle('hide', !visiblePeriod);
          this.btnAutoDeletePeriod.classList.toggle('is-readonly', !!visiblePeriod && !canManageAutoDelete);
        });
      }
      if(this.btnSendGift) {
        if(isInitialApply) {
          this.btnSendGift.classList.add('hide');
        }
        if(this.giftButtonBasePeerEligible(peerId) && !isBot) {
          callbackify(ackedPeerFull.result, (peerFull) => {
            if(!middleware()) {
              return;
            }
            callbackify(ackedGlobalPrivacy.result, (globalPrivacy) => {
              if(!middleware()) {
                return;
              }
              this.btnSendGift.classList.toggle('hide', !this.shouldShowGiftButton(peerFull, globalPrivacy));
            });
          });
        } else {
          this.btnSendGift.classList.add('hide');
        }
      }
      haveSomethingInControl ||= this.chat.isBotforum && this.chat.canManageBotforumTopics;
      this.botStartBtn.classList.toggle('hide', haveSomethingInControl);
      if(this.messageInput) {
        const nextCanSend = canSend || haveSomethingInControl;
        const nextCanSendPlain = canSendPlain && !this.chat.isTemporaryThread;
        const nextText = peerId.isUser() ? options.text : undefined;
        const nextEntities = peerId.isUser() ? options.entities : undefined;
        const inputChanged = isInitialApply ||
          lastUpdateInput.canSend !== nextCanSend ||
          lastUpdateInput.canSendPlain !== nextCanSendPlain ||
          !deepEqual(lastUpdateInput.placeholderParams, placeholderParams) ||
          lastUpdateInput.text !== nextText ||
          lastUpdateInput.entities !== nextEntities;
        if(inputChanged) {
          lastUpdateInput = {
            canSend: nextCanSend,
            canSendPlain: nextCanSendPlain,
            placeholderParams,
            text: nextText,
            entities: nextEntities
          };
          this.updateMessageInput(nextCanSend, nextCanSendPlain, placeholderParams, nextText, nextEntities);
          this.messageInputField?.onFakeInput(undefined, true);
        }
        if(isInitialApply) {
          this.messageInput.dataset.peerId = '' + peerId;
          if(filteredAttachMenuButtons && attachMenu) {
            filteredAttachMenuButtons.then((visible) => {
              if(!middleware()) {
                return;
              }
              attachMenu.toggleAttribute('disabled', !visible.length);
              attachMenu.classList.toggle('btn-disabled', !visible.length);
            });
          }
        }
      }
      this.startParam = startParam;
      if(isInitialApply || neededFakeContainer !== lastCenteredFakeContainer) {
        lastCenteredFakeContainer = neededFakeContainer;
        this._center(neededFakeContainer, false);
      }
      const nextStarsAmount = this.chat?.starsAmount;
      if(isInitialApply || nextStarsAmount !== lastStarsAmount) {
        lastStarsAmount = nextStarsAmount;
        this.setStarsAmount(nextStarsAmount);
      }
      const nextInputState = {
        isMonoforumAllChats: isMonoforum && canManageDirectMessages && !monoforumThreadId,
        isReplying: !!this.helperType
      };
      if(isInitialApply ||
        lastInputState.isMonoforumAllChats !== nextInputState.isMonoforumAllChats ||
        lastInputState.isReplying !== nextInputState.isReplying) {
        lastInputState = nextInputState;
        this.inputState.set(nextInputState);
      }
      this.peerChanging = false;
      didInitialApply = true;
    };
    const scheduleApply = createCoalescedCallback(() => {
      if(!middleware()) {
        return;
      }
      apply();
    });
    clearTimeout(this.deferredChromeTimer);
    this.deferredChromeTimer = undefined;
    this.unbindChatChrome?.();
    this.unbindChatChrome = undefined;
    this.deferredChromeTimer = setTimeout(() => {
      this.deferredChromeTimer = undefined;
      if(!middleware()) {
        return;
      }
      bindChatChrome(this, peerId, () => {
        if(!middleware()) {
          return;
        }
        scheduleApply();
      }, {withPeerSettings: false});
    }, 80);
    void this.getNeededFakeContainer(startParam).then((neededFakeContainer) => {
      if(!middleware() || this.swrInputExtras.neededFakeContainer === neededFakeContainer) {
        return;
      }
      this.swrInputExtras.neededFakeContainer = neededFakeContainer;
      scheduleApply();
    }).catch(noop);
    if(this.messageInput) {
      void this.getPlaceholderParams(true).then((placeholderParams) => {
        if(!middleware() || deepEqual(this.swrInputExtras.placeholderParams, placeholderParams)) {
          return;
        }
        this.swrInputExtras.placeholderParams = placeholderParams;
        scheduleApply();
      }).catch(noop);
    }
    void this.chat.canManageAutoDelete().then((canManage) => {
      if(!middleware() || this.swrInputExtras.canManageAutoDelete === canManage) {
        return;
      }
      this.swrInputExtras.canManageAutoDelete = canManage;
      scheduleApply();
    }).catch(noop);
    void wrapPeerTitle({peerId, onlyFirstName: true}).then((title) => {
      if(!middleware() || this.swrInputExtras.peerTitleShort === title) {
        return;
      }
      this.swrInputExtras.peerTitleShort = title;
      if(this.chat.isPremiumRequired) {
        scheduleApply();
      }
    }).catch(noop);
    return apply;
  }

  async center(animate = false) {
    return this.centerImpl(animate);
  }

  async getNeededFakeContainer(startParam = this.startParam) {
    return this.getNeededFakeContainerImpl(startParam);
  }

  async setDraft(draft, fromUpdate = true, force = false) {
    return this.setDraftImpl(draft, fromUpdate, force);
  }

  static async showSlowModeTooltipIfNeeded({ peerId, element, container, sendingFew, textOverflow, emoticonsDropdown: _emoticonsDropdown }) {
    return showSlowModeTooltipIfNeededImpl({peerId, element, container, sendingFew, textOverflow, emoticonsDropdown: _emoticonsDropdown});
  }

  async clearInput(canSetDraft = true, fireEvent = true, clearValue = '') {
    return this.clearInputImpl(canSetDraft, fireEvent, clearValue);
  }

  static async sendMessageWithForward({ sendingParams, inputField, chatType, forwarding, sendTextParams = {}, forwardParams = {}, slowModeParams, paidMessageInterceptor, ephemeral, text }) {
    return sendMessageWithForwardImpl(this, {sendingParams, inputField, chatType, forwarding, sendTextParams, forwardParams, slowModeParams, paidMessageInterceptor, ephemeral, text});
  }

  async sendMessage(force = false, ephemeralCommandReceiverId) {
    return this.sendMessageImpl(force, ephemeralCommandReceiverId);
  }

  async sendMessageWithDocument({ document, force = false, clearDraft = false, silent = false, target, ignoreNoPremium }) {
    return this.sendMessageWithDocumentImpl({document, force, clearDraft, silent, target, ignoreNoPremium});
  }

  async watchDownloadProgress({ getDownloadPromise, getResult, middleware, cancel }) {
    return this.watchDownloadProgressImpl({getDownloadPromise, getResult, middleware, cancel});
  }
}

Object.assign(
  ChatInput.prototype,
  inputHandlerMethods,
  constructElementMethods,
  chatListenerMethods,
  draftAndStateMethods,
  composerAndAutocompleteMethods,
  sendingMethods,
  helperAndEditingMethods
);

ChatInput.AUTO_COMPLETE_REG_EXP = AUTO_COMPLETE_REG_EXP;
ChatInput.MESSAGE_INPUT_MAX_HEIGHT_DEFAULT = MESSAGE_INPUT_MAX_HEIGHT_DEFAULT;
ChatInput.MESSAGE_INPUT_MAX_HEIGHT_MOBILE = MESSAGE_INPUT_MAX_HEIGHT_MOBILE;
ChatInput.MESSAGE_INPUT_MAX_HEIGHT_MIN = MESSAGE_INPUT_MAX_HEIGHT_MIN;
ChatInput.SHORT_VIEWPORT_HEIGHT = SHORT_VIEWPORT_HEIGHT;
ChatInput.SHORT_VIEWPORT_RESERVED = SHORT_VIEWPORT_RESERVED;

export default ChatInput;
