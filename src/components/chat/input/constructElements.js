import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import ChatRecording from '@components/chat/recording/chatRecording';
import {ButtonMenuSync} from '@components/buttonMenu';
import ButtonIcon from '@components/buttonIcon';
import I18n from '@lib/langPack';
import ButtonCorner from '@components/buttonCorner';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import ReplyKeyboard from '@components/chat/replyKeyboard.js';
import ChatBotCommands from '@components/chat/botCommands';
import wrapDraftText from '@lib/richTextProcessor/wrapDraftText';
import Icon from '@components/icon';
import createBadge from '@helpers/createBadge';
import createContextMenu from '@helpers/dom/createContextMenu';
import backend, {BACKEND_EVENTS} from '@backend';

export const constructElementMethods = {
  /** @internal — used to hot-reload the input state with freshly evaluated code */
  reloadInputState(create) {
    if(!this.inputState) {
      return;
    }
    const carried = {...this.inputState.store};
    this.inputState.dispose();
    this.inputState = create(this, carried);
  },

  applyAiEditorText(text) {
    const node = wrapDraftText(text.text, {
      entities: text.entities,
      middleware: this.getMiddleware(),
      wrappingForPeerId: this.chat.peerId
    });
    this.setInputValue(node, false, true);
  },

  freezeFocused(focused) {
    if(this.freezedFocused === focused) {
      return;
    }
    this.freezedFocused = focused;
    this.updateSendBtn();
  },

  createButtonIcon(...args) {
    if(this.noRipple) {
      args[1] ??= {};
      args[1].noRipple = true;
    }
    const button = ButtonIcon(...args);
    button.tabIndex = -1;
    return button;
  },

  constructGoDownButton() {
    this.goDownBtn = ButtonCorner({icon: 'arrow_down', className: 'bubbles-corner-button chat-secondary-button bubbles-go-down hide'});
    this.inputContainer.append(this.goDownBtn);
    attachClickEvent(this.goDownBtn, (e) => {
      cancelEvent(e);
      this.chat.bubbles.onGoDownClick();
    }, {listenerSetter: this.listenerSetter});
  },

  constructReplyElements() {
    this.replyElements.container = document.createElement('div');
    this.replyElements.container.classList.add('reply-wrapper', 'rows-wrapper-row');
    this.replyElements.content = document.createElement('div');
    this.replyElements.content.classList.add('reply-wrapper-content');
    this.replyElements.iconBtn = this.createButtonIcon('');
    this.replyElements.cancelBtn = this.createButtonIcon('close reply-cancel', {noRipple: true});
    this.replyElements.content.append(this.replyElements.iconBtn, this.replyElements.cancelBtn);
    this.replyElements.container.append(this.replyElements.content);
    attachClickEvent(this.replyElements.cancelBtn, this.onHelperCancel, {listenerSetter: this.listenerSetter});
    attachClickEvent(this.replyElements.content, this.onHelperClick, {listenerSetter: this.listenerSetter});
    const buttons = [{
      icon: 'message_jump',
      text: 'ShowMessage',
      onClick: () => {
        this.onHelperClick();
        this.replyHover.toggle(false);
      }
    }, this.replyElements.replyInAnother = {
      icon: 'replace',
      text: 'ReplyToAnotherChat',
      onClick: () => this.changeReplyRecipient()
    }, this.replyElements.doNotReply = {
      icon: 'delete',
      text: 'DoNotReply',
      onClick: this.onHelperCancel,
      danger: true
    }, this.replyElements.doNotQuote = {
      icon: 'delete',
      text: 'DoNotQuote',
      onClick: this.onHelperCancel,
      danger: true
    }];
    const btnMenu = this.replyElements.menuContainer = ButtonMenuSync({
      buttons,
      listenerSetter: this.listenerSetter
    });
    btnMenu.classList.add('reply-line-menu', 'top-right');
    if(!IS_TOUCH_SUPPORTED) {
      this.replyHover = this.createReplyLineHover(btnMenu);
    }
  },

  constructForwardElements() {
    const onHideAuthorClick = () => {
      isChangingAuthor = true;
    };
    const onHideCaptionClick = () => {
      isChangingAuthor = false;
    };
    const forwardElements = this.forwardElements = {};
    let isChangingAuthor = false;
    const forwardButtons = [
      forwardElements.showSender = {
        text: 'Chat.Alert.Forward.Action.Show1',
        onClick: onHideAuthorClick,
        checkForClose: () => this.canToggleHideAuthor(),
        radioGroup: 'author'
      },
      forwardElements.hideSender = {
        text: 'Chat.Alert.Forward.Action.Hide1',
        onClick: onHideAuthorClick,
        checkForClose: () => this.canToggleHideAuthor(),
        radioGroup: 'author'
      },
      forwardElements.showCaption = {
        text: 'Chat.Alert.Forward.Action.ShowCaption',
        onClick: onHideCaptionClick,
        radioGroup: 'caption'
      },
      forwardElements.hideCaption = {
        text: 'Chat.Alert.Forward.Action.HideCaption',
        onClick: onHideCaptionClick,
        radioGroup: 'caption'
      },
      forwardElements.changePeer = {
        text: 'Chat.Alert.Forward.Action.Another',
        onClick: () => {
          this.changeForwardRecipient();
        },
        icon: 'replace'
      },
      {
        icon: 'delete',
        text: 'DoNotForward',
        onClick: this.onHelperCancel,
        danger: true
      }
    ];
    const forwardBtnMenu = forwardElements.container = ButtonMenuSync({
      buttons: forwardButtons,
      radioGroups: [{
        name: 'author',
        onChange: (value) => {
          const checked = !!+value;
          if(isChangingAuthor) {
            this.forwardWasDroppingAuthor = !checked;
          }
          const replyTitle = this.replyElements.content.querySelector('.reply-title');
          if(replyTitle) {
            const el = replyTitle.firstElementChild;
            const i = I18n.weakMap.get(el);
            const langPackKey = forwardElements.showSender.checkboxField.checked ? 'Chat.Accessory.Forward' : 'Chat.Accessory.Hidden';
            i.key = langPackKey;
            i.update();
          }
        },
        checked: 0
      }, {
        name: 'caption',
        onChange: (value) => {
          const checked = !!+value;
          let b;
          if(checked && this.forwardWasDroppingAuthor !== undefined) {
            b = this.forwardWasDroppingAuthor ? forwardElements.hideSender : forwardElements.showSender;
          } else {
            b = checked ? forwardElements.showSender : forwardElements.hideSender;
          }
          b.checkboxField.checked = true;
        },
        checked: 0
      }],
      listenerSetter: this.listenerSetter
    });
    forwardBtnMenu.classList.add('reply-line-menu', 'top-right');
    if(!IS_TOUCH_SUPPORTED) {
      this.forwardHover = this.createReplyLineHover(forwardBtnMenu);
    }
    forwardElements.modifyArgs = forwardButtons.slice(0, -2);
  },

  constructWebPageElements() {
    this.webPageElements = {};
    const buttons = [this.webPageElements.above = {
      text: 'AboveMessage',
      onClick: () => {},
      radioGroup: 'position'
    }, this.webPageElements.below = {
      text: 'BelowMessage',
      onClick: () => {},
      radioGroup: 'position'
    }, this.webPageElements.larger = {
      text: 'LargerMedia',
      onClick: () => {},
      radioGroup: 'size'
    }, this.webPageElements.smaller = {
      text: 'SmallerMedia',
      onClick: () => {},
      radioGroup: 'size'
    }, {
      text: 'WebPage.RemovePreview',
      onClick: () => {
        this.onHelperCancel();
      },
      icon: 'delete',
      danger: true
    }];
    const btnMenu = this.webPageElements.container = ButtonMenuSync({
      buttons,
      radioGroups: [{
        name: 'position',
        onChange: (value) => {
          this.invertMedia = !!+value;
          this.saveDraftDebounced?.();
        },
        checked: 0
      }, {
        name: 'size',
        onChange: (value) => {
          this.webPageOptions.largeMedia = !!+value;
          this.webPageOptions.smallMedia = !+value;
          this.saveDraftDebounced?.();
        },
        checked: 0
      }],
      listenerSetter: this.listenerSetter
    });
    btnMenu.classList.add('reply-line-menu', 'top-right');
    if(!IS_TOUCH_SUPPORTED) {
      this.webPageHover = this.createReplyLineHover(btnMenu);
    }
  },

  constructMentionButton(kind = 'mention') {
    const isReaction = kind === 'reaction';
    const isPollVote = kind === 'pollVote';
    const icon = isPollVote ? 'poll' : (isReaction ? 'reactions' : 'mention');
    const btn = ButtonCorner({icon, className: 'bubbles-corner-button chat-secondary-button bubbles-go-mention bubbles-go-reaction'});
    const badge = createBadge('span', 24, 'primary');
    btn.append(badge);
    this.inputContainer.append(btn);
    attachClickEvent(btn, (e) => {
      cancelEvent(e);
      const middleware = this.getMiddleware();
      const peerId = this.chat.peerId;
      backend.threads.getNextUnreadMention({peerId, threadId: this.chat.threadId, isReaction, isPollVote}).then(async(mid) => {
        if(!middleware() || !mid) {
          return;
        }
        const result = await this.chat.setMessageId({lastMsgId: mid});
        await result?.promise?.catch(() => {});
        if(!middleware()) {
          return;
        }
        if(!isPollVote) {
          this.chat.bubbles.reobserveUnreadContent(peerId, mid);
        }
      });
    }, {listenerSetter: this.listenerSetter});
    createContextMenu({
      buttons: [{
        icon: 'readchats',
        text: isPollVote ? 'ReadAllPollVotes' : (isReaction ? 'ReadAllReactions' : 'ReadAllMentions'),
        onClick: () => {
          backend.threads.markMentionsRead({peerId: this.chat.peerId, threadId: this.chat.threadId, isReaction, isPollVote});
        }
      }],
      listenTo: btn,
      listenerSetter: this.listenerSetter
    });
    if(isPollVote) {
      this.goPollVoteUnreadBadge = badge;
      this.goPollVoteBtn = btn;
    } else if(isReaction) {
      this.goReactionUnreadBadge = badge;
      this.goReactionBtn = btn;
    } else {
      this.goMentionUnreadBadge = badge;
      this.goMentionBtn = btn;
    }
  },

  constructScheduledButton() {
    this.btnScheduled = this.createButtonIcon('scheduled btn-scheduled float hide', {noRipple: true});
    attachClickEvent(this.btnScheduled, () => {
      this.appImManager.openScheduled(this.chat.peerId);
    }, {listenerSetter: this.listenerSetter});
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.SCHEDULED_NEW, ({peerId}) => {
      if(this.chat.peerId !== peerId) {
        return;
      }
      this.btnScheduled.classList.remove('hide');
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.SCHEDULED_DELETE, ({peerId}) => {
      if(this.chat.peerId !== peerId) {
        return;
      }
      backend.messages.getScheduled({peerId: this.chat.peerId, cachedOnly: true}).then((value) => {
        this.btnScheduled.classList.toggle('hide', !value.length);
      });
    }));
  },

  constructReplyMarkup() {
    this.btnToggleReplyMarkup = this.createButtonIcon('botcom toggle-reply-markup float hide', {noRipple: true});
    this.replyKeyboard = new ReplyKeyboard({
      appendTo: this.rowsWrapper,
      listenerSetter: this.listenerSetter,
      btnHover: this.btnToggleReplyMarkup,
      chatInput: this,
      middleware: this.middlewareHelper.get()
    });
    this.listenerSetter.add(this.replyKeyboard)('open', () => this.btnToggleReplyMarkup.classList.add('active'));
    this.listenerSetter.add(this.replyKeyboard)('close', () => this.btnToggleReplyMarkup.classList.remove('active'));
  },

  constructBotCommands() {
    this.botCommands = new ChatBotCommands(this.rowsWrapper, this);
    this.botCommandsToggle = document.createElement('div');
    this.botCommandsToggle.classList.add('new-message-bot-commands');
    this.botCommandsToggle.append(Icon('webview', 'new-message-bot-commands-view-icon'));
    const scaler = document.createElement('div');
    scaler.classList.add('new-message-bot-commands-icon-scale');
    const icon = this.botCommandsIcon = document.createElement('div');
    icon.classList.add('animated-menu-icon', 'animated-menu-close-icon');
    scaler.append(icon);
    this.botCommandsView = document.createElement('div');
    this.botCommandsView.classList.add('new-message-bot-commands-view');
    this.botCommandsToggle.append(scaler, this.botCommandsView);
    let webViewTempId = 0, waitingForWebView = false;
    attachClickEvent(this.botCommandsToggle, (e) => {
      cancelEvent(e);
      if(this.hasOffset?.type !== 'commands' || !this.hasOffset.forwards) {
        return;
      }
      const botId = this.chat.peerId.toUserId();
      const {botMenuButton} = this;
      if(botMenuButton) {
        if(waitingForWebView) {
          return;
        }
        const tempId = ++webViewTempId;
        waitingForWebView = true;
        Promise.resolve().then(() => {
          if(webViewTempId !== tempId) {
            return;
          }
          return this.chat.openWebApp({
            botId,
            url: botMenuButton.url,
            buttonText: botMenuButton.text,
            fromBotMenu: true
          });
        }).finally(() => {
          if(webViewTempId === tempId) {
            waitingForWebView = false;
          }
        });
        return;
      }
      const middleware = this.getMiddleware();
      const isShown = icon.classList.contains('state-back');
      if(isShown) {
        this.botCommands.toggle(true);
      } else {
        this.botCommands.setUserId(botId, middleware);
      }
    }, {listenerSetter: this.listenerSetter});
    this.botCommands.addEventListener('visible', () => {
      icon.classList.add('state-back');
    });
    this.botCommands.addEventListener('hiding', () => {
      icon.classList.remove('state-back');
    });
  },

  constructRecorder() {
    // All recording state + behaviour lives in ChatRecording now; constructing
    // it wires the recorders, mounts the voice + video panels, and installs the
    // record-mode switch menu.
    this.recordingController = new ChatRecording(this);
  }
};
