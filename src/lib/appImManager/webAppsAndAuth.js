import {ScreenSize} from '@helpers/mediaSizes';
import {bindActiveWindowListener} from '@helpers/appWindow';
import host, {HOST_EVENTS} from '@/host';
import I18n from '@lib/langPack';
import cancelEvent from '@helpers/dom/cancelEvent';
import PopupElement from '@components/popups';
import {toast, toastNew} from '@components/toast';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import PopupPeer from '@components/popups/peer';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import themeController from '@helpers/themeController';
import findUpClassName from '@helpers/dom/findUpClassName';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import findUpTag from '@helpers/dom/findUpTag';
import {createStoriesViewerWithPeer} from '@components/stories/viewer';
import {emojiAnimationContainer} from '@components/wrappers/stickerAnimation';
import {findUpAvatar} from '@components/avatarNew';
import PopupWebApp from '@components/popups/webApp';
import {setPeerColors} from '@helpers/dom/setPeerColors';
import {useAppState} from '@stores/appState';
import {openWebAppInAppBrowser, openGameInAppBrowser} from '@components/browser';
import IS_WEB_APP_BROWSER_SUPPORTED from '@environment/webAppBrowserSupport';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import backend from '@backend';
import {BackendErrorKind, UrlAuthResultKind} from '@backend/model';

async function chooseLoginCode(url, domain, {codes, first}) {
  const code = await new Promise((resolve) => {
    const popup = PopupElement.createPopup(PopupPeer, 'popup-login-match', {
      titleLangKey: 'AuthMatchTitle',
      descriptionLangKey: 'AuthMatchCode',
      descriptionLangArgs: [domain],
      buttons: codes.map((value) => ({text: value, callback: () => resolve(value)}))
    });
    popup.addEventListener('close', () => resolve());
    popup.show();
  });
  if(!code) {
    await backend.account.declineUrlAuth(url);
    return;
  }
  if(first && !await backend.account.checkLoginMatch(url, code)) {
    toastNew({langPackKey: 'AuthMatchExpired'});
    return;
  }
  return code;
}

export const webAppsAndAuthMethods = {
  async confirmBotWebViewInner({botId, requestWriteAccess, showDisclaimer}) {
    const peerId = botId.toPeerId();
    if(showDisclaimer) {
      const checkbox = {
        text: 'WebApp.Disclaimer.Check',
        textArgs: [wrapRichText(I18n.format('WebAppDisclaimerUrl', true))]
      };
      return confirmationPopup({
        titleLangKey: 'TermsOfUse',
        descriptionLangKey: 'BotWebAppDisclaimerSubtitle',
        checkbox,
        button: {
          langKey: 'Continue',
          onlyWithCheckbox: checkbox
        }
      });
    }
    return confirmationPopup({
      title: await wrapPeerTitle({peerId}),
      descriptionLangKey: 'BotWebViewStartPermission',
      checkbox: requestWriteAccess ? {
        text: 'OpenUrlOption2',
        textArgs: [await wrapPeerTitle({peerId})],
        checked: true
      } : undefined,
      button: {
        langKey: 'BotWebAppInstantViewOpen'
      },
      peerId
    });
  },

  async pushBotIdAsConfirmed(botId) {
    const [appState, setAppState] = useAppState();
    if(appState.confirmedWebViews.includes(botId)) {
      return;
    }
    await setAppState('confirmedWebViews', [...appState.confirmedWebViews, botId]);
  },

  async confirmBotWebView(options) {
    const [appState] = useAppState();
    if(
      options.ignoreConfirmedState ||
      options.showDisclaimer ||
      !appState.confirmedWebViews.includes(options.botId)
    ) {
      const haveWriteAccess = await this.confirmBotWebViewInner(options);
      await this.pushBotIdAsConfirmed(options.botId);
      return haveWriteAccess;
    }
  },

  async toggleBotInAttachMenu(botId, enable, attachMenuBot) {
    attachMenuBot ?? (attachMenuBot = await backend.bots.getAttachMenuBot(botId));
    const isInactive = backend.model.peer.isAttachMenuBotInactive(attachMenuBot);
    if(isInactive === !enable) {
      return attachMenuBot;
    }
    const showInAttachMenu = backend.model.peer.showInAttachMenu(attachMenuBot);
    const showInSideMenu = backend.model.peer.showInSideMenu(attachMenuBot);
    if(isInactive) {
      await this.confirmBotWebViewInner({botId, showDisclaimer: true});
      await this.pushBotIdAsConfirmed(botId);
      const haveWriteAccess = true;
      const updatedBot = await backend.bots.toggleBotInAttachMenu({botId, enabled: true, writeAllowed: haveWriteAccess});
      if(updatedBot && typeof updatedBot === 'object') {
        attachMenuBot = updatedBot;
      }
      toastNew({
        langPackKey: showInAttachMenu && showInSideMenu ?
          'BotAttachMenuShortcatAddedAttachAndSide' : (showInAttachMenu ?
            'BotAttachMenuShortcatAddedAttach' :
            'BotAttachMenuShortcatAddedSide'),
        langPackArguments: [wrapEmojiText(backend.model.peer.attachMenuBot(attachMenuBot)?.shortName)]
      });
    } else {
      const updatedBot = await backend.bots.toggleBotInAttachMenu({botId, enabled: false});
      if(updatedBot && typeof updatedBot === 'object') {
        attachMenuBot = updatedBot;
      }
      toastNew({
        langPackKey: showInAttachMenu && showInSideMenu ?
          'WebApp.AttachRemove.SuccessAll' : (showInAttachMenu ?
            'WebApp.AttachRemove.Success' :
            'WebApp.AttachRemove.SuccessSide'),
        langPackArguments: [wrapEmojiText(backend.model.peer.attachMenuBot(attachMenuBot)?.shortName)]
      });
    }
    return attachMenuBot;
  },

  // the guard-bot disclaimer names both the chat and the bot, and is shown on every join attempt
  // (the mini app gets to see the user before they are a member) — same as tdesktop's forced confirmation
  async confirmGuardBotWebView({botId, chatTitle}) {
    const peerId = botId.toPeerId(false);
    return confirmationPopup({
      titleLangKey: 'TermsOfUse',
      descriptionLangKey: 'WebAppGuardDisclaimerText',
      descriptionLangArgs: [
        chatTitle,
        await getPeerTitle({peerId, plainText: true}),
        wrapRichText(I18n.format('WebAppDisclaimerUrl', true))
      ],
      button: {
        langKey: 'BotWebAppInstantViewOpen'
      },
      peerId
    });
  },

  async openWebApp(options) {
    options.botId ??= backend.model.peer.attachMenuBot(options.attachMenuBot)?.peerId;
    options.themeParams ??= backend.model.payment.createDataJson(JSON.stringify(themeController.getThemeParamsForWebView()));
    const onClose = options.onClose;
    const joinChat = options.joinChat;
    delete options.onClose; // to avoid passing it to the worker
    delete options.joinChat;
    if(!joinChat && !options.attachMenuBot) {
      try {
        options.attachMenuBot = await backend.bots.getAttachMenuBot(options.botId);
      } catch{}
    }
    if(!options.noConfirmation) {
      if(joinChat) {
        await this.confirmGuardBotWebView({
          botId: options.botId,
          chatTitle: joinChat.chatTitle
        });
        await this.pushBotIdAsConfirmed(options.botId);
      } else {
        const attachMenuBot = options.attachMenuBot;
        let needDisclaimer;
        if(options.fromSideMenu) {
          if(backend.model.peer.needsSideMenuDisclaimer(attachMenuBot)) {
            needDisclaimer = true;
          } else {
            await this.pushBotIdAsConfirmed(options.botId);
          }
        } else {
          const user = backend.peers.peek(options.botId.toPeerId(false));
          needDisclaimer = backend.model.peer.isBotAttachMenu(user) && backend.model.peer.isAttachMenuBotInactive(attachMenuBot);
        }
        if(needDisclaimer) {
          options.attachMenuBot = await this.toggleBotInAttachMenu(options.botId, true, attachMenuBot);
        } else {
          await this.confirmBotWebView({
            botId: options.botId
          });
        }
      }
    }
    if(joinChat && !joinChat.flow.active) {
      return;
    }
    try {
      const cacheKeyArr = [options.botId, options.startParam];
      if(options.fromBotMenu || options.fromSideMenu || options.main) {
        cacheKeyArr.push('main');
      }
      if(joinChat) {
        cacheKeyArr.push('join', joinChat.queryId);
      }
      const cacheKey = cacheKeyArr.join('-');
      const webViewResultUrl = joinChat ?
        await backend.invites.requestJoinWebView(joinChat.queryId, options.themeParams) :
        await backend.bots.requestWebView(options);
      if(joinChat && !joinChat.flow.active) {
        return;
      }
      const webViewQueryId = backend.model.keyboard.webViewQueryId(webViewResultUrl);
      if(joinChat && webViewQueryId !== undefined) {
        this.addJoinChatQueryId(joinChat.flow, webViewQueryId);
      }
      if(joinChat?.flow.pendingWebViewUrl) {
        webViewResultUrl.url = joinChat.flow.pendingWebViewUrl;
        joinChat.flow.pendingWebViewUrl = undefined;
      }
      const joinChatQueryIds = joinChat ?
        [joinChat.queryId, webViewQueryId].filter((queryId) => queryId !== undefined) :
        undefined;
      const webAppOnClose = joinChat ? () => {
        try {
          onClose?.();
        } finally {
          this.closeJoinChatFlow(joinChat.flow);
        }
      } : onClose;
      const webAppOptions = {
        webViewResultUrl,
        webViewOptions: options,
        attachMenuBot: options.attachMenuBot,
        cacheKey,
        onClose: webAppOnClose,
        joinChat: joinChatQueryIds ? {queryIds: joinChatQueryIds} : undefined
      };
      if(joinChat) {
        joinChat.flow.isWebAppOpen = true;
      }
      if(!IS_WEB_APP_BROWSER_SUPPORTED || options.forcePopup) {
        PopupElement.createPopup(PopupWebApp, webAppOptions);
      } else {
        await openWebAppInAppBrowser(webAppOptions);
      }
    } catch(err) {
      if(joinChat) {
        joinChat.flow.isWebAppOpen = false;
      }
      if(backend.model.error.kind(err) === BackendErrorKind.INVALID_PEER && options.attachMenuBot) {
        toastNew({
          langPackKey: 'BotAlreadyAddedToAttachMenu'
        });
      } else if(joinChat) {
        throw err;
      }
    }
  },

  async openJoinChatWebView({botId, queryId, peerId}, chatTitle) {
    const flow = this.createJoinChatFlow(queryId);
    if(!flow) {
      return;
    }
    // an invite-link join has no chat yet, so the title comes from the invite the caller showed
    chatTitle ?? (chatTitle = peerId ? await getPeerTitle({peerId, plainText: true, useManagers: true}) : '');
    try {
      await this.openWebApp({
        botId,
        peerId: peerId ?? botId.toPeerId(false),
        joinChat: {queryId, flow, chatTitle}
      });
    } catch(err) {
      const type = err?.type;
      if(type) {
        toast(type);
      }
    } finally {
      if(!flow.isWebAppOpen) {
        this.closeJoinChatFlow(flow);
      }
    }
  },

  createJoinChatFlow(queryId) {
    if(this.joinChatFlowsByQueryId.has(String(queryId))) {
      return;
    }
    const flow = {
      active: true,
      isWebAppOpen: false,
      queryIds: new Set()
    };
    this.addJoinChatQueryId(flow, queryId);
    return flow;
  },

  addJoinChatQueryId(flow, queryId) {
    const key = String(queryId);
    flow.queryIds.add(key);
    this.joinChatFlowsByQueryId.set(key, flow);
  },

  closeJoinChatFlow(flow) {
    if(!flow.active) {
      return;
    }
    flow.active = false;
    flow.isWebAppOpen = false;
    for(const queryId of flow.queryIds) {
      if(this.joinChatFlowsByQueryId.get(queryId) === flow) {
        this.joinChatFlowsByQueryId.delete(queryId);
      }
    }
  },

  async playGame(message) {
    const media = message.media;
    const game = media?.game;
    if(!backend.model.media.isGame(game)) {
      return;
    }
    try {
      const callbackAnswer = await backend.bots.callbackButtonClick({peerId: message.peerId, mid: message.mid, game: true});
      if(!callbackAnswer?.url) {
        return;
      }
      openGameInAppBrowser({
        game,
        message,
        url: callbackAnswer.url
      });
    } catch{}
  },

  handleUrlAuth(options) {
    const {peerId, mid, buttonId, url} = options;
    const openWindow = (url) => {
      safeWindowOpen(url);
    };
    const onUrlAuthResultAccepted = (urlAuthResult) => {
      openWindow(urlAuthResult.url);
    };
    const onUrlAuthResult = async(urlAuthResult) => {
      const resultKind = backend.model.message.urlAuthResultKind(urlAuthResult);
      if(resultKind === UrlAuthResultKind.REQUEST) {
        const match = backend.model.message.loginMatch(urlAuthResult);
        let matchCode;
        if(match?.first) {
          matchCode = await chooseLoginCode(url, urlAuthResult.domain, match);
          if(!matchCode) return;
        }
        const b = document.createElement('b');
        b.append(urlAuthResult.domain);
        const peerTitle = await wrapPeerTitle({peerId: backend.session.peekMyId()});
        const botPeerTitle = await wrapPeerTitle({peerId: urlAuthResult.bot.id.toPeerId()});
        const logInCheckbox = {
          text: 'OpenUrlOption1',
          textArgs: [b.cloneNode(true), peerTitle],
          checked: true
        };
        const allowMessagesCheckbox = backend.model.message.isUrlAuthRequestWriteAccess(urlAuthResult) ? {
          text: 'OpenUrlOption2',
          textArgs: [botPeerTitle],
          checked: true
        } : undefined;
        const checkboxes = [
          logInCheckbox,
          allowMessagesCheckbox
        ];
        const confirmationPromise = confirmationPopup({
          titleLangKey: 'OpenUrlTitle',
          button: {
            langKey: 'Open'
          },
          descriptionLangKey: 'OpenUrlAlert2',
          descriptionLangArgs: [b],
          checkboxes: checkboxes.filter(Boolean)
        });
        if(allowMessagesCheckbox) {
          logInCheckbox.checkboxField.input.addEventListener('change', () => {
            const disabled = !logInCheckbox.checkboxField.checked;
            allowMessagesCheckbox.checkboxField.toggleDisability(disabled);
            if(disabled) {
              allowMessagesCheckbox.checkboxField.checked = false;
            }
          });
        }
        const [logInChecked, allowMessagesChecked] = await confirmationPromise;
        if(!logInChecked) {
          await backend.account.declineUrlAuth(url);
          openWindow(url);
          return;
        }
        if(match && !match.first) {
          matchCode = await chooseLoginCode(url, urlAuthResult.domain, match);
          if(!matchCode) return;
        }
        const result = await backend.account.acceptUrlAuth({
          url, peerId, messageId: mid, buttonId, allowWrite: allowMessagesChecked, matchCode
        });
        return onUrlAuthResult(result);
      } else if(resultKind === UrlAuthResultKind.ACCEPTED) {
        onUrlAuthResultAccepted(urlAuthResult);
      } else {
        openWindow(url);
      }
    };
    return backend.account.requestUrlAuth({url, peerId, messageId: mid, buttonId}).then(onUrlAuthResult).catch((error) => {
      if(isConfirmationCanceled(error)) return backend.account.declineUrlAuth(url);
      toastNew({langPackKey: 'Error.AnError'});
    });
  },

  handleAutologinDomains() {
    const onAuthAnchorClick = (element) => {
      const action = backend.session.peekExternalLinkAction(element.href);
      if(!action) {
        return;
      }
      if(action.kind === 'url_auth') {
        this.handleUrlAuth({url: element.href});
        cancelEvent();
        return;
      }
      if(action.kind === 'autologin') {
        const originalUrl = element.dataset.originalUrl ?? (element.dataset.originalUrl = element.href);
        element.href = action.url;
        setTimeout(() => {
          element.href = originalUrl;
          delete element.dataset.originalUrl;
        }, 0);
      }
    };
    const onSponsoredAnchorClick = (element) => {
      const bubble = findUpClassName(element, 'bubble');
      if(!bubble) {
        return;
      }
      const message = bubble.message;
      this.clickIfSponsoredMessage(message);
    };
    // Global link / story-avatar click handling — follow the active window so links and story avatars
    // are still clickable when the client is popped into a Document PiP window.
    bindActiveWindowListener((w) => w.document, 'click', async(e) => {
      const anchor = findUpTag(e.target, 'A');
      if(anchor?.href) {
        onAuthAnchorClick(anchor);
      }
      if(anchor) {
        onSponsoredAnchorClick(anchor);
      }
      const avatar = findUpAvatar(e.target);
      if(avatar && avatar.classList.contains('has-stories') && !findUpClassName(e.target, 'stories-list')) {
        this.openStoriesFromAvatar(avatar);
      }
    });
  },

  handlePeerColors() {
    let lastHelpPeerColors;
    const onHelpPeerColors = (helpPeerColors = lastHelpPeerColors) => {
      const user = backend.peers.peek(backend.session.peekMyId());
      setPeerColors(helpPeerColors.colors, user);
      lastHelpPeerColors = helpPeerColors;
    };
    host.events.on(HOST_EVENTS.THEME_CHANGED, () => onHelpPeerColors());
    backend.account.getPeerColors().then(onHelpPeerColors);
  },

  clickIfSponsoredMessage(message) {
    const sponsoredMessage = message?.sponsoredMessage;
    if(!sponsoredMessage) {
      return;
    }
    backend.messages.clickSponsored(backend.model.message.sponsoredDetails(sponsoredMessage).id);
  },

  async openStoriesFromAvatar(avatar) {
    const storyId = +avatar.dataset.storyId;
    createStoriesViewerWithPeer({
      target: () => avatar,
      peerId: avatar.dataset.peerId.toPeerId(),
      id: storyId || undefined
    });
  },

  // * opens the peer's full story ring positioned at the first unread story
  // * (like tapping their avatar), matching how Android opens a story notification
  openStoriesForPeer(peerId, storyId) {
    return createStoriesViewerWithPeer({peerId, id: storyId});
  },

  getStackFromElement(element) {
    let possibleBubble = findUpClassName(element, 'bubble');
    if(!possibleBubble) {
      const group = findUpClassName(element, 'bubbles-group');
      if(group) {
        possibleBubble = group.querySelector('.bubble');
      }
    }
    if(!possibleBubble) {
      return;
    }
    const chatContainer = findUpClassName(possibleBubble, 'chat');
    const chat = chatContainer && this.chats.find((chat) => chat.container === chatContainer);
    const peerId = chat?.peerId;
    const mid = +possibleBubble.dataset.mid;
    const message = possibleBubble.message || (peerId && backend.messages.peek(peerId, mid));
    return {
      peerId,
      mid,
      message: message,
      isOut: message ? backend.model.message.isOut(message) : undefined
    };
  },

  deleteFilesIterative(callback) {
    return this.cacheStorage.timeoutOperation((cache) => {
      const perf = performance.now();
      return cache.keys().then((requests) => {
        const promises = requests.map((request) => {
          return cache.match(request).then((response) => {
            return callback(response);
          });
        });
        return Promise.all(promises).then((values) => {
          values.map((isBad, idx) => {
            if(!isBad) {
              return;
            }
            const request = requests[idx];
            return cache.delete(request);
          });
          return Promise.all(values.filter(Boolean));
        });
      }).then(() => {
        this.log('deleted files', performance.now() - perf);
      });
    });
  },

  toggleChatGradientAnimation() {},

  appendEmojiAnimationContainer(screen) {
    const appendTo = screen === ScreenSize.mobile ? this.columnEl : document.body;
    if(emojiAnimationContainer.parentElement !== appendTo) {
      appendTo.append(emojiAnimationContainer);
    }
  }
};
