import emoticonsDropdown from '@components/emoticonsDropdown';
import PopupNewMedia, {getCurrentNewMediaPopup} from '@components/popups/newMedia';
import {toastNew} from '@components/toast';
import StickersHelper from '@components/chat/stickersHelper';
import ChatInputPlate from '@components/chat/controlPlate.js';
import PopupSendGift from '@components/popups/sendGift';
import ButtonIcon from '@components/buttonIcon';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import Button from '@components/button';
import SendMenu from '@components/chat/sendContextMenu';
import rootScope from '@lib/rootScope';
import PopupPinMessage from '@components/popups/unpinMessage';
import I18n, {i18n} from '@lib/langPack';
import {canUploadAsWhenEditing} from '@components/chat/utils';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import EmojiHelper from '@components/chat/emojiHelper';
import CommandsHelper from '@components/chat/commandsHelper';
import QuickReplyHelper from '@components/chat/quickReplyHelper';
import AutocompleteHelperController from '@components/chat/autocompleteHelperController';
import MentionsHelper from '@components/chat/mentionsHelper';
import HashtagsHelper from '@components/chat/hashtagsHelper';
import InlineHelper from '@components/chat/inlineHelper';
import debounce from '@helpers/schedulers/debounce';
import {BOT_START_PARAM, SEND_WHEN_ONLINE_TIMESTAMP} from '@appManagers/constants';
import PopupElement from '@components/popups';
import getAttachMenuBotIcon from '@appManagers/utils/attachMenuBots/getAttachMenuBotIcon';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {ChatType} from '@components/chat/chatType';
import createBadge from '@helpers/createBadge';
import PopupPremium from '@components/popups/premium';
import {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import showChecklistPopup from '@components/popups/checklist';
import showFrozenPopup from '@components/popups/frozen';
import {wrapAsyncClickHandler} from '@helpers/wrapAsyncClickHandler';
import {canEditMessageMediaWithEditor, getEditMediaLangKey} from '@components/chat/editMessageMedia';
import {createAutoDeleteIcon} from '@components/autoDeleteIcon';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import formatDuration from '@helpers/formatDuration';
import openComposerAiEditor from '@components/chat/composerAiEditor';
import {PEER_EXCEPTIONS, POSTING_NOT_ALLOWED_MAP, REPLY_IN_TOPIC} from '@components/chat/input/shared';

function buildAttachMenuButtons(input) {
  return [{
    icon: 'image',
    text: 'Chat.Input.Attach.PhotoOrVideo',
    onClick: () => input.onAttachClick(false, true, true),
    verify: () => canUploadAsWhenEditing({asWhat: 'media', message: input.editMessage})
  }, {
    icon: 'document',
    text: 'Chat.Input.Attach.Document',
    onClick: () => input.onAttachClick(true),
    verify: () => canUploadAsWhenEditing({asWhat: 'document', message: input.editMessage})
  }, {
    icon: 'location',
    text: 'AttachLocation',
    onClick: () => input.sendCurrentLocation(),
    verify: () => !input.editMsgId && !input.ephemeralComposer && !!navigator.geolocation
  }, {
    icon: 'livelocation',
    text: 'AttachLiveLocation',
    onClick: () => input.sendCurrentLocation(true),
    verify: () => !input.editMsgId && !input.ephemeralComposer && !!navigator.geolocation
  }, {
    icon: 'brush',
    get text() {
      return getEditMediaLangKey(input.editMessage);
    },
    onClick: () => input.editMediaWithEditor(),
    verify: () => canEditMessageMediaWithEditor(input.editMessage)
  }, {
    icon: 'gift',
    text: 'GiftPremium',
    onClick: () => input.chat.appImManager.giftPremium(input.chat.peerId),
    verify: () => {
      if(input.editMsgId) {
        return;
      }
      return input.chat && Promise.all([
        input.chat.canGiftPremium(),
        input.managers.apiManager.getAppConfig()
      ]).then(([canGift, {premium_gift_attach_menu_icon}]) => canGift && premium_gift_attach_menu_icon);
    }
  }, {
    icon: 'poll',
    text: 'Poll',
    onClick: async() => {
      if(input.ephemeralComposer) {
        return;
      }
      const pollsAction = 'send_polls';
      if(!(await input.chat.canSend(pollsAction))) {
        toastNew({langPackKey: POSTING_NOT_ALLOWED_MAP[pollsAction]});
        return;
      }
      const {default: openComposerPollPopup} = await import('@components/chat/composerPollPopup');
      const supportedMediaTypes = ['link'];
      const supportedPromises = [
        [input.chat.canSend('send_photos'), 'photo'],
        [input.chat.canSend('send_stickers'), 'sticker'],
        [input.chat.canSend('send_videos'), 'video'],
        [input.chat.canSend('send_gifs'), 'gif']
      ];
      for(const [canSendPromise, type] of supportedPromises) {
        if(await canSendPromise) {
          supportedMediaTypes.push(type);
        }
      }
      if(input.ephemeralComposer) {
        return;
      }
      openComposerPollPopup({
        isBroadcast: input.chat.isBroadcast,
        supportedMediaTypes,
        onSubmit: async(payload) => {
          if(input.ephemeralComposer) {
            return;
          }
          const attachments = [
            payload.descriptionAttachment,
            payload.explanationAttachment,
            ...payload.pollOptions.map((option) => option.attachment)
          ];
          const requiredRights = new Set();
          for(const attachment of attachments) {
            if(!attachment) {
              continue;
            }
            switch(attachment.type) {
              case 'photo':
                requiredRights.add('send_photos');
                break;
              case 'sticker':
                requiredRights.add('send_stickers');
                break;
              case 'video':
                requiredRights.add(attachment.isAnimated ? 'send_gifs' : 'send_videos');
                break;
            }
          }
          for(const right of requiredRights) {
            if(!(await input.chat.canSend(right))) {
              toastNew({langPackKey: POSTING_NOT_ALLOWED_MAP[right]});
              return;
            }
          }
          if(input.ephemeralComposer) {
            return;
          }
          const sendingParams = input.chat.getMessageSendingParams();
          const preparedPaymentResult = await input.chat.input.paidMessageInterceptor.prepareStarsForPayment(1);
          if(preparedPaymentResult === PAYMENT_REJECTED) {
            return;
          }
          sendingParams.confirmedPaymentResult = preparedPaymentResult;
          await input.managers.appPollsManager.sendPollMessage(sendingParams, payload);
        }
      });
    },
    verify: () => {
      if(input.editMsgId || input.ephemeralComposer) {
        return;
      }
      return (!input.chat.isMonoforum && input.chat.peerId.isAnyChat()) || input.chat.isBot || input.chat.peerId === rootScope.myId;
    }
  }, {
    icon: 'checkround',
    text: 'Checklist',
    onClick: async() => {
      if(input.ephemeralComposer) {
        return;
      }
      if(input.chat.peerId.isAnyChat()) {
        const action = 'send_polls';
        if(!(await input.chat.canSend(action))) {
          toastNew({langPackKey: POSTING_NOT_ALLOWED_MAP[action]});
          return;
        }
      }
      if(!rootScope.premium) {
        PopupPremium.show();
        return;
      }
      if(input.ephemeralComposer) {
        return;
      }
      showChecklistPopup({chat: input.chat});
    },
    verify: () => !input.editMsgId && !input.chat.isMonoforum && !input.ephemeralComposer
  }];
}

function initControlPlate(input) {
  const makeControlButton = (langKey, filled) => {
    const button = Button(`btn-primary ${filled ? 'btn-color-primary' : 'btn-transparent'} text-bold chat-input-control-button chat-input-plate-button`);
    button.append(langKey instanceof HTMLElement ? langKey : i18n(langKey));
    return button;
  };
  input.botStartBtn = makeControlButton('BotStart');
  input.unblockBtn = makeControlButton('Unblock');
  input.joinBtn = input.chat.topbar && makeControlButton('ChannelJoin', true);
  input.channelMuteBtn = makeControlButton('ChatList.Context.Mute');
  input.channelMuteBtn.classList.add('hide');
  input.onlyPremiumBtnText = new I18n.IntlElement({key: 'Chat.Input.PremiumRequiredButton', args: [0, document.createElement('a')]});
  input.onlyPremiumBtn = makeControlButton(input.onlyPremiumBtnText.element);
  const frozenText = document.createElement('span');
  frozenText.classList.add('chat-input-frozen-text');
  const frozenText1 = i18n('Chat.Input.FrozenButton1');
  frozenText1.classList.add('danger');
  const frozenText2 = i18n('Chat.Input.FrozenButton2');
  frozenText2.classList.add('secondary', 'chat-input-frozen-text-subtitle');
  frozenText.append(frozenText1, frozenText2);
  input.frozenBtn = makeControlButton(frozenText);
  attachClickEvent(input.botStartBtn, input.startBot, {listenerSetter: input.listenerSetter});
  attachClickEvent(input.unblockBtn, input.unblockUser, {listenerSetter: input.listenerSetter});
  attachClickEvent(input.onlyPremiumBtn, () => {
    PopupPremium.show();
  }, {listenerSetter: input.listenerSetter});
  attachClickEvent(input.frozenBtn, () => {
    showFrozenPopup();
  }, {listenerSetter: input.listenerSetter});
  input.joinBtn && attachClickEvent(input.joinBtn, input.chat.topbar.onJoinClick.bind(input.chat.topbar, input.joinBtn), {listenerSetter: input.listenerSetter});
  attachClickEvent(input.channelMuteBtn, () => {
    input.managers.appMessagesManager.togglePeerMute({peerId: input.chat.peerId});
  }, {listenerSetter: input.listenerSetter});
  input.pinnedControlBtn = Button('btn-primary btn-transparent text-bold chat-input-control-button chat-input-plate-button', {icon: 'unpin'});
  input.listenerSetter.add(input.pinnedControlBtn)('click', () => {
    const peerId = input.chat.peerId;
    PopupElement.createPopup(PopupPinMessage, peerId, 0, true, () => {
      input.chat.appImManager.setPeer({isDeleting: true});
      const originalChat = input.chat.appImManager.chat;
      if(originalChat.topbar.pinnedMessage) {
        originalChat.topbar.pinnedMessage.setHidden(true);
      }
    });
  });
  input.openChatBtn = makeControlButton('OpenChat');
  attachClickEvent(input.openChatBtn, () => {
    input.chat.appImManager.setInnerPeer({
      peerId: input.chat.threadId
    });
  }, {listenerSetter: input.listenerSetter});
  input.directControlBtn = input.createButtonIcon('comments hide');
  attachClickEvent(input.directControlBtn, () => {
    const channel = input.chat.peer;
    const monoforumId = channel?.linked_monoforum_id;
    if(monoforumId) {
      input.chat.appImManager.setInnerPeer({peerId: monoforumId.toPeerId(true)});
    }
  }, {listenerSetter: input.listenerSetter});
  input.giftControlBtn = input.createButtonIcon('gift hide');
  attachClickEvent(input.giftControlBtn, () => {
    PopupElement.createPopup(PopupSendGift, {peerId: input.chat.peerId});
  }, {listenerSetter: input.listenerSetter});
  const controlPlate = ChatInputPlate({
    left: input.directControlBtn,
    right: input.giftControlBtn,
    center: [
      input.botStartBtn,
      input.unblockBtn,
      input.joinBtn,
      input.channelMuteBtn,
      input.onlyPremiumBtn,
      input.frozenBtn,
      input.pinnedControlBtn,
      input.openChatBtn
    ].filter(Boolean)
  });
  input.controlContainer.append(...[
    controlPlate,
    input.replyInTopicOverlay
  ].filter(Boolean));
}

export function initPeerHelpersPostControls(input) {
  if(REPLY_IN_TOPIC) {
    input.replyInTopicOverlay = document.createElement('div');
    input.replyInTopicOverlay.classList.add('reply-in-topic-overlay', 'hide');
    input.replyInTopicOverlay.append(i18n('Chat.Input.ReplyToAnswer'));
  }
  input.btnSendGift = input.createButtonIcon('gift toggle-send-gift float hide', {noRipple: true});
  attachClickEvent(input.btnSendGift, () => {
    PopupElement.createPopup(PopupSendGift, {peerId: input.chat.peerId});
  }, {listenerSetter: input.listenerSetter});
  input.inputMessageContainer = document.createElement('div');
  input.inputMessageContainer.classList.add('input-message-container');
  input.composerControls.configureAiEditor({
    container: input.inputMessageContainer,
    onClick: () => openComposerAiEditor({
      instance: input,
      inputField: input.messageInputField,
      onApply: (text) => input.applyAiEditorText(text),
      canSend: true
    })
  });
  input.inputState.set({inputMessageContainerInited: true});
  if(input.goDownBtn) {
    input.goDownUnreadBadge = createBadge('span', 24, 'primary');
    input.goDownBtn.append(input.goDownUnreadBadge);
  }
  if(!input.excludeParts.mentionButton) {
    input.constructMentionButton();
    input.constructMentionButton('reaction');
    input.constructMentionButton('pollVote');
  }
  if(!input.excludeParts.scheduled) {
    input.constructScheduledButton();
  }
  if(!input.excludeParts.replyMarkup) {
    input.constructReplyMarkup();
  }
  if(!input.excludeParts.botCommands) {
    input.constructBotCommands();
  }
  input.sendCurrentLocation = async(live = false) => {
    if(!navigator.geolocation) {
      toastNew({langPackKey: 'Error.AnError'});
      return;
    }
    let position;
    try {
      position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          maximumAge: 30000,
          timeout: 15000
        });
      });
    } catch(err) {
      void err;
      toastNew({langPackKey: 'Error.AnError'});
      return;
    }
    const {latitude, longitude, accuracy} = position.coords;
    const sendingParams = input.chat.getMessageSendingParams();
    const locationOptions = {
      ...sendingParams,
      latitude,
      longitude,
      accuracyRadius: Number.isFinite(accuracy) ? Math.round(accuracy) : undefined
    };
    try {
      if(live) {
        await input.managers.appMessagesManager.sendLiveLocation(locationOptions);
      } else {
        await input.managers.appMessagesManager.sendLocation(locationOptions);
      }
    } catch(err) {
      void err;
      toastNew({langPackKey: 'Error.AnError'});
    }
  };
  input.attachMenuButtons = buildAttachMenuButtons(input);
  const attachMenuButtons = input.attachMenuButtons.slice();
  ButtonMenuToggle({
    container: input.attachMenu,
    buttonOptions: {noRipple: true},
    listenerSetter: input.listenerSetter,
    direction: 'top-right',
    buttons: input.attachMenuButtons,
    onOpenBefore: input.excludeParts.attachMenu ? undefined : async() => {
      const attachMenuBots = (input.chat.isMonoforum || input.editMsgId) ? [] : await input.managers.appAttachMenuBotsManager.getAttachMenuBots();
      const buttons = attachMenuButtons.slice();
      const attachMenuBotsButtons = attachMenuBots.filter((attachMenuBot) => {
        return attachMenuBot.pFlags.show_in_attach_menu;
      }).map((attachMenuBot) => {
        const icon = getAttachMenuBotIcon(attachMenuBot);
        return {
          regularText: wrapEmojiText(attachMenuBot.short_name),
          onClick: () => {
            input.chat.openWebApp({attachMenuBot, fromAttachMenu: true});
          },
          iconDoc: icon?.icon,
          verify: async() => {
            let found = false;
            const verifyMap = {
              attachMenuPeerTypeSameBotPM: () => input.chat.peerId.toUserId() === attachMenuBot.bot_id,
              attachMenuPeerTypeBotPM: () => input.chat.isBot,
              attachMenuPeerTypePM: () => input.chat.peerId.isUser(),
              attachMenuPeerTypeChat: () => input.chat.isAnyGroup,
              attachMenuPeerTypeBroadcast: () => input.chat.isBroadcast
            };
            for(const peerType of attachMenuBot.peer_types) {
              const verify = verifyMap[peerType._];
              found = await verify();
              if(found) {
                break;
              }
            }
            return found;
          }
        };
      });
      buttons.splice(buttons.length, 0, ...attachMenuBotsButtons);
      input.attachMenuButtons.splice(0, input.attachMenuButtons.length, ...buttons);
    },
    onOpen: () => {
      input.emoticonsDropdown?.toggle(false);
      input.onMenuToggle?.(true);
    },
    onClose: () => {
      input.onMenuToggle?.(false);
    }
  });
  input.attachMenu.classList.add('attach-file');
  input.btnSuggestPost = ButtonIcon('suggested hide');
  attachClickEvent(input.btnSuggestPost, wrapAsyncClickHandler(async() => {
    await input.openSuggestPostPopup();
  }));
  input.btnAutoDeletePeriod = ButtonIcon('auto_delete_circle_clock hide');
  attachClickEvent(input.btnAutoDeletePeriod, wrapAsyncClickHandler(async() => {
    if(await input.chat.canManageAutoDelete()) {
      await input.chat.openAutoDeleteMessagesCustomTimePopup();
      return;
    }
    const period = await input.managers.appMessagesManager.getAutoDeletePeriod(input.chat.peerId);
    if(period) {
      toastNew({
        langPackKey: 'AutoDeleteAfter',
        langPackArguments: [wrapFormattedDuration(formatDuration(period, 1))]
      });
    }
  }));
  input.fileInput = document.createElement('input');
  input.fileInput.type = 'file';
  input.fileInput.multiple = true;
  input.fileInput.style.display = 'none';
  input.composerControls.content.append(...[
    input.botCommandsToggle,
    input.inputMessageContainer,
    input.btnScheduled,
    input.btnToggleReplyMarkup,
    input.btnSuggestPost,
    input.btnAutoDeletePeriod,
    input.btnSendGift,
    input.fileInput
  ].filter(Boolean));
  input.inputState.refresh();
  if(input.replyElements?.container) {
    input.rowsWrapper.append(input.replyElements.container);
  }
  input.autocompleteHelperController = new AutocompleteHelperController();
  input.stickersHelper = new StickersHelper(input.rowsWrapper, input.autocompleteHelperController, input.chat, input.managers);
  input.emojiHelper = new EmojiHelper(input.rowsWrapper, input.autocompleteHelperController, input, input.managers);
  input.emojiHelper.addSibling(input.stickersHelper);
  input.emojiHelper.attachStickersHelper(input.stickersHelper);
  if(!input.excludeParts.commandsHelper) {
    input.commandsHelper = new CommandsHelper(input.rowsWrapper, input.autocompleteHelperController, input, input.managers);
    input.quickReplyHelper = new QuickReplyHelper({
      appendTo: input.rowsWrapper,
      controller: input.autocompleteHelperController,
      chatInput: input,
      managers: input.managers,
      onSent: () => {
        void input.clearInput();
      }
    });
  }
  input.mentionsHelper = new MentionsHelper(input.rowsWrapper, input.autocompleteHelperController, input, input.managers);
  input.hashtagsHelper = new HashtagsHelper(input.rowsWrapper, input.autocompleteHelperController, input);
  input.inlineHelper = new InlineHelper(input.rowsWrapper, input.autocompleteHelperController, input.chat, input.managers);
  input.rowsWrapper.append(input.composerControls.host);
  input.btnCancelRecord = input.createButtonIcon('binfilled btn-circle btn-record-cancel chat-input-secondary-button chat-secondary-button');
  input.addStarsBadge();
}

export function initPeerHelpersFinalize(input) {
  input.sendMenu = new SendMenu({
    onSilentClick: () => {
      input.sendSilent = true;
      if(input.recording) {
        input.recordingController.finishRecordingFromMenu();
      } else {
        input.sendMessage();
      }
    },
    onScheduleClick: () => {
      if(input.recording) {
        input.scheduleSending(() => input.recordingController.finishRecordingFromMenu());
      } else {
        input.scheduleSending(undefined);
      }
    },
    onSendWhenOnlineClick: () => {
      if(input.recording) {
        input.setScheduleTimestamp(SEND_WHEN_ONLINE_TIMESTAMP, () => input.recordingController.finishRecordingFromMenu());
      } else {
        input.setScheduleTimestamp(SEND_WHEN_ONLINE_TIMESTAMP, input.sendMessage.bind(input, true));
      }
    },
    middleware: input.chat.destroyMiddlewareHelper.get(),
    openSide: 'top-left',
    onContextElement: input.btnSend,
    onOpen: () => {
      const good = !input.ephemeralComposer &&
        input.chat.type !== ChatType.Scheduled &&
        (input.recording || !input.isInputEmpty() || !!(input.forwarding && Object.keys(input.forwarding).length)) &&
        !input.editMsgId;
      if(good) {
        input.emoticonsDropdown?.toggle(false);
      }
      return good;
    },
    onToggle: (open) => input.recordingController.setVoiceRecordingMenuGuard(open),
    canSendWhenOnline: input.canSendWhenOnline,
    onRef: (element) => {
      input.btnSendContainer.append(element);
    },
    withEffects: () => input.chat.peerId.isUser() && input.chat.peerId !== rootScope.myId,
    effect: input.effect,
    onEffect: input.setEffect
  });
  input.inputContainer.append(...[input.btnReaction].filter(Boolean));
  if(input.btnToggleEmoticons) {
    input.emoticonsDropdown.attachButtonListener(input.btnToggleEmoticons, input.listenerSetter);
    input.listenerSetter.add(input.emoticonsDropdown)('open', input.onEmoticonsOpen);
    input.listenerSetter.add(input.emoticonsDropdown)('close', input.onEmoticonsClose);
    if(emoticonsDropdown === input.emoticonsDropdown) {
      input.composerControls.setResponsiveTarget(input.emoticonsDropdown.getElement());
    }
  }
  input.attachMessageInputField();
  input.listenerSetter.add(rootScope)('settings_updated', () => {
    if(input.stickersHelper || input.emojiHelper) {
      input.previousQuery = '';
      input.checkAutocomplete();
    }
    input.messageInputField?.onFakeInput();
  });
  if(input.chat) {
    input.setChatListeners();
  }
  input.constructRecorder();
  input.updateSendBtn();
  input.listenerSetter.add(input.fileInput)('change', (e) => {
    const fileList = e.target.files;
    const selectedFiles = Array.from(fileList);
    const ephemeralSnapshot = input.fileSelectionEphemeralSnapshot;
    input.fileSelectionEphemeralSnapshot = undefined;
    const isEphemeral = !!ephemeralSnapshot || input.ephemeralComposer;
    const files = isEphemeral ? selectedFiles.slice(0, 1) : selectedFiles;
    if(files.length !== selectedFiles.length) {
      toastNew({langPackKey: 'Ephemeral.SingleAttachment'});
    }
    input.fileSelectionPromise.resolve(files);
    if(!files.length) {
      return;
    }
    const newMediaPopup = getCurrentNewMediaPopup();
    if(newMediaPopup) {
      newMediaPopup.addFiles(files);
    } else {
      PopupElement.createPopup(PopupNewMedia, input.chat, files, input.willAttachType, undefined, undefined, ephemeralSnapshot);
    }
    input.fileInput.value = '';
  }, false);
  attachClickEvent(input.btnSend, input.onBtnSendClick, {listenerSetter: input.listenerSetter, touchMouseDown: true});
  input.saveDraftDebounced = debounce(() => input.saveDraft(), 2500, false, true);
  initControlPlate(input);
}

export const chatListenerMethods = {
  setChatListeners() {
    this.listenerSetter.add(rootScope)('global_privacy_update', () => {
      this.updateGiftButtonVisibility();
    });
    this.listenerSetter.add(rootScope)('peer_full_update', (peerId) => {
      if(peerId === this.chat?.peerId) {
        this.updateGiftButtonVisibility();
        this.updateEphemeralComposer();
        if(this.previousQuery?.startsWith('/')) {
          this.previousQuery = undefined;
          this.checkAutocomplete();
        }
      }
    });
    this.listenerSetter.add(rootScope)('draft_updated', ({peerId, threadId, monoforumThreadId, draft, force}) => {
      if(!draft && force && this.chat.peerId === peerId && this.chat.isMonoforum) {
        this.setDraft(draft, true, force);
        return;
      }
      if(this.chat.threadId !== threadId || this.chat.monoforumThreadId !== monoforumThreadId || this.chat.peerId !== peerId || PEER_EXCEPTIONS.has(this.chat.type)) {
        return;
      }
      if(!draft) {
        if(!force && this.saveDraftDebounced.isDebounced()) {
          return;
        }
        this.saveDraftDebounced.clearTimeout();
      }
      this.setDraft(draft, true, force);
    });
    this.listenerSetter.add(this.appImManager)('peer_changing', (chat) => {
      if(this.chat === chat && (this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion)) {
        this.saveDraft();
      }
    });
    this.listenerSetter.add(this.appImManager)('chat_changing', ({from, to}) => {
      if(this.chat === from) {
        this.autocompleteHelperController.toggleListNavigation(false);
      } else if(this.chat === to) {
        this.autocompleteHelperController.toggleListNavigation(true);
      }
    });
    this.listenerSetter.add(rootScope)('scheduled_delete', ({peerId, mids}) => {
      if(this.chat.type === ChatType.Scheduled && this.chat.peerId === peerId && mids.includes(this.editMsgId)) {
        this.onMessageSent();
      }
    });
    this.listenerSetter.add(rootScope)('history_delete', ({peerId, msgs}) => {
      if(this.chat.peerId === peerId && !PEER_EXCEPTIONS.has(this.chat.type)) {
        if(msgs.has(this.editMsgId)) {
          this.onMessageSent();
        }
        if(this.replyToMsgId && msgs.has(this.replyToMsgId)) {
          this.clearHelper();
        }
      }
    });
    this.listenerSetter.add(rootScope)('ephemeral_history_delete', ({peerId, msgs}) => {
      if(this.chat.peerId === peerId && this.replyToMsgId && msgs.has(this.replyToMsgId)) {
        this.clearHelper();
      }
    });
    this.listenerSetter.add(rootScope)('dialogs_multiupdate', (dialogs) => {
      if(dialogs.has(this.chat.peerId) && (this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion)) {
        if(this.startParam === BOT_START_PARAM) {
          this.setStartParam();
        } else {
          this.center(true);
        }
      }
    });
    this.listenerSetter.add(rootScope)('auto_delete_period_update', ({peerId, period}) => {
      if(this.chat.peerId !== peerId) {
        return;
      }
      if(period) {
        this.btnAutoDeletePeriod.replaceChildren(createAutoDeleteIcon(period));
        this.btnAutoDeletePeriod.classList.remove('hide');
      } else {
        this.btnAutoDeletePeriod.classList.add('hide');
      }
    });
    this.listenerSetter.add(rootScope)('dialog_notify_settings', (dialog) => {
      if(this.chat.peerId === dialog.peerId) {
        this.updateChannelMuteButton();
      }
    });
  }
};
