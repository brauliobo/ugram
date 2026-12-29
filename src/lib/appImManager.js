import animationIntersector from '@components/animationIntersector';
import appSidebarLeft from '@components/sidebarLeft';
import mediaSizes, {ScreenSize} from '@helpers/mediaSizes';
import {bindActiveWindowListener, getAppWindow, getOverlayRoot} from '@helpers/appWindow';
import {logger, LogTypes} from '@lib/logger';
import rootScope from '@lib/rootScope';
import SetTransition from '@components/singleTransition';
import useHeavyAnimationCheck from '@hooks/useHeavyAnimationCheck';
import {MOUNT_CLASS_TO} from '@config/debug';
import appNavigationController from '@components/appNavigationController';
import {i18n} from '@lib/langPack';
import cancelEvent from '@helpers/dom/cancelEvent';
import PopupElement from '@components/popups';
import singleInstance from '@lib/singleInstance';
import {hideToast, toast, toastNew} from '@components/toast';
import telegramMeWebManager from '@lib/telegramMeWebManager';
import {formatDate, ONE_DAY} from '@helpers/date';
import createTopbarCall from '@components/topbarCall';
import confirmationPopup from '@components/confirmationPopup';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import IS_CALL_SUPPORTED from '@environment/callSupport';
import getVisibleRect from '@helpers/dom/getVisibleRect';
import {CLICK_EVENT_NAME, simulateClickEvent} from '@helpers/dom/clickEvent';
import PopupCall from '@components/call';
import appChatBackground from '@components/chat/bubbles/chatBackground';
import {IS_CHROMIUM, IS_FIREFOX} from '@environment/userAgent';
import compareVersion from '@helpers/compareVersion';
import uiNotificationsManager from '@lib/uiNotificationsManager';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapRichText, {ENTITY_ELEMENT_MAP} from '@lib/richTextProcessor/wrapRichText';
import {SETTINGS_INIT} from '@config/state';
import CacheStorageController from '@lib/files/cacheStorage';
import themeController from '@helpers/themeController';
import {initDesktopShortcuts} from '@lib/desktopShortcuts';
import overlayCounter from '@helpers/overlayCounter';
import appDialogsManager from '@lib/appDialogsManager';
import idleController from '@helpers/idleController';
import EventListenerBase from '@helpers/eventListenerBase';
import callsController from '@lib/calls/callsController';
import apiManagerProxy from '@lib/apiManagerProxy';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import findUpClassName from '@helpers/dom/findUpClassName';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import {AppBackgroundTab} from '@components/vueTabs/chatBackgroundModel';
import liteMode from '@helpers/liteMode';
import LottiePlayer from '@lib/lottie/lottiePlayer';
import internalLinkProcessor from '@lib/internalLinkProcessor';
import lottieLoader from '@lib/lottie/lottieLoader';
import {emojiAnimationContainer} from '@components/wrappers/stickerAnimation';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {savedReactionTags} from '@components/chat/reactions';
import {wrapSlowModeLeftDuration} from '@components/wrappers/wrapDuration';
import showChatToast from '@components/chat/chatToast';
import anchorCallback from '@helpers/dom/anchorCallback';
import PopupPremium from '@components/popups/premium';
import {createProxiedManagersForAccount} from '@lib/getProxiedManagers';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import useLockScreenShortcut from '@appManagers/utils/useLockScreenShortcut';
import createChatAudio from '@components/chat/audio';
import AudioAssetPlayer from '@helpers/audioAssetPlayer';
import {useAppSettings} from '@stores/appSettings';
import {ButtonMenuSync} from '@components/buttonMenu';
import contextMenuController from '@helpers/contextMenuController';
import positionMenu from '@helpers/positionMenu';
import {copyTextToClipboard} from '@helpers/clipboard';
import showDatePickerPopup from '@components/popups/datePicker';
import noop from '@helpers/noop';
import LruCache from '@helpers/lruCache';
import {setAppImManager} from '@lib/appImManagerInstance';
import {
  APP_TABS,
  DISCUSSION_OPEN_ERROR_TYPES,
  INACCESSIBLE_CHANNEL_ERROR_TYPES,
  MAX_CACHED_CHATS,
  getInaccessibleChatLangKey,
  isInaccessibleChatError,
  isPeerForbidden
} from '@lib/appImManager/shared';
import {createConstructorHandlers} from '@lib/appImManager/constructorHandlers';
import {webAppsAndAuthMethods} from '@lib/appImManager/webAppsAndAuth';
import {callMethods} from '@lib/appImManager/calls';
import {listenersAndDndMethods} from '@lib/appImManager/listenersAndDnd';
import {openAndBackgroundMethods} from '@lib/appImManager/openAndBackground';
import {chatSwitchingMethods} from '@lib/appImManager/chatSwitching';
import {typingAndStatusMethods} from '@lib/appImManager/typingAndStatus';

export {
  MAX_CACHED_CHATS,
  INACCESSIBLE_CHANNEL_ERROR_TYPES,
  DISCUSSION_OPEN_ERROR_TYPES,
  isInaccessibleChatError,
  isPeerForbidden,
  getInaccessibleChatLangKey,
  APP_TABS
};

export class AppImManager extends EventListenerBase {
  constructor() {
    super(...arguments);
    this.columnEl = document.getElementById('column-center');
    this.offline = false;
    this.updateStatusInterval = 0;
    this.setPeerPromise = null;
    this.chats = [];
    this.warmChats = new LruCache({
      maxSize: MAX_CACHED_CHATS,
      onEvict: (_key, warmChat) => {
        this.destroyWarmChatInstance(warmChat);
      }
    });
    this.joinChatFlowsByQueryId = new Map();
    this.cacheStorage = new CacheStorageController('cachedFiles');
    this.isShiftLockShortcut = false;
    Object.assign(this, createConstructorHandlers(this));
  }

  get myId() {
    return rootScope.myId;
  }

  get chat() {
    return this.chats[this.chats.length - 1];
  }

  showLimitReplacedToast(limitType, subtitleKey, subtitlePremiumKey) {
    if(rootScope.premium) {
      toastNew({langPackKey: subtitlePremiumKey});
      return;
    }
    this.managers.apiManager.getLimit(limitType, true).then((limitPremium) => {
      toastNew({
        langPackKey: subtitleKey,
        langPackArguments: [
          anchorCallback(() => {
            hideToast();
            PopupPremium.show({feature: 'double_limits'});
          }),
          limitPremium
        ]
      });
    });
  }

  construct(managers) {
    this.managers = managers;
    internalLinkProcessor.construct(managers);
    uiNotificationsManager.constructAndStartAll();
    appMediaPlaybackController.construct(managers);
    this.log = logger('IM', LogTypes.Log | LogTypes.Warn | LogTypes.Debug | LogTypes.Error);
    this.backgroundPromises = {};
    // Pre-cache the bundled wallpaper svg for every base entry — multiple base themes
    // can reference the same `pattern` slug, so we dedupe via the cache itself.
    SETTINGS_INIT.themes.forEach((theme) => {
      theme.settings?.forEach(({wallpaper}) => {
        const slug = wallpaper?.slug;
        if(!slug) {
          return;
        }
        const url = 'assets/img/' + slug + '.svg' + (IS_FIREFOX ? '?1' : '');
        ChatBackgroundStore.setBackgroundUrlToCache({slug, url});
      });
    });
    this.selectTab(APP_TABS.CHATLIST);
    idleController.addEventListener('change', (idle) => {
      this.offline = idle;
      this.updateStatus();
      if(idle) {
        clearInterval(this.updateStatusInterval);
      } else {
        this.updateStatusInterval = window.setInterval(() => this.updateStatus(), 50e3);
      }
    });
    this.appChatBackground = appChatBackground;
    this.appChatBackground.attach(document.body);
    this.chatsContainer = document.createElement('div');
    this.chatsContainer.classList.add('chats-container', 'tabs-container');
    this.chatsContainer.dataset.animation = 'navigation';
    this.appendEmojiAnimationContainer(mediaSizes.activeScreen);
    this.columnEl.append(this.chatsContainer);
    this.createNewChat();
    this.chatsSelectTab(this.chat);
    appNavigationController.onHashChange = this.onHashChange;
    this.setSettings();
    rootScope.addEventListener('settings_updated', this.setSettings);
    rootScope.addEventListener('join_conference', (input) => void this.joinConference(input).catch(noop));
    const onPremiumToggle = (isPremium) => {
      if(document.body.classList.contains('is-premium') === isPremium) {
        return;
      }
      document.body.classList.toggle('is-premium', isPremium);
      this.dispatchEvent('premium_toggle', isPremium);
    };
    rootScope.addEventListener('premium_toggle', onPremiumToggle);
    rootScope.addEventListener('join_chat_webview_decision', (update) => {
      const flow = this.joinChatFlowsByQueryId.get(String(update.query_id));
      if(!flow) {
        return;
      }
      if(update.result._ === 'joinChatBotResultWebView') {
        if(!flow.isWebAppOpen) {
          flow.pendingWebViewUrl = update.result.url;
        }
        return;
      }
      const hadOpenWebApp = flow.isWebAppOpen;
      this.closeJoinChatFlow(flow);
      const peerId = getPeerId(update.peer);
      const peer = apiManagerProxy.getPeer(peerId);
      const isBroadcast = peer?._ === 'channel' && !!peer.pFlags.broadcast;
      const langPackKey = update.result._ === 'joinChatBotResultApproved' ?
        (isBroadcast ? 'GroupRequestApprovedChannel' : 'GroupRequestApproved') :
        update.result._ === 'joinChatBotResultDeclined' ?
          (isBroadcast ? 'GroupRequestDeclinedChannel' : 'GroupRequestDeclined') :
          (isBroadcast ? 'GroupRequestSentChannel' : 'GroupRequestSent');
      toastNew({langPackKey});
      if(hadOpenWebApp && update.result._ === 'joinChatBotResultApproved' && peer) {
        // `open` (not `setInnerPeer`) so a forum lands on its topics tab, like PopupJoinChatInvite
        void this.open({peerId});
      }
    });
    onPremiumToggle(rootScope.premium);
    this.managers.rootScope.getPremium().then(onPremiumToggle);
    useHeavyAnimationCheck(() => {
      animationIntersector.setOnlyOnePlayableGroup('lock');
      animationIntersector.checkAnimations2(true);
    }, () => {
      animationIntersector.setOnlyOnePlayableGroup();
      animationIntersector.checkAnimations2(false);
    });
    themeController.AppBackgroundTab = AppBackgroundTab;
    themeController.appChatBackground = appChatBackground;
    if(IS_FIREFOX && apiManagerProxy.oldVersion && compareVersion(apiManagerProxy.oldVersion, '1.4.3') === -1) {
      this.deleteFilesIterative((response) => {
        return response.headers.get('Content-Type') === 'image/svg+xml';
      }).then(() => {
        this.applyCurrentTheme({noSetTheme: true});
      });
    } else {
      this.applyCurrentTheme({noSetTheme: true});
    }
    // * fix simultaneous opened both sidebars, can happen when floating sidebar is opened with left sidebar
    mediaSizes.addEventListener('changeScreen', (from, to) => {
      this.handleScreenChange(from, to);
    });
    const sidebarOverlay = document.querySelector('.sidebar-left-overlay');
    if(sidebarOverlay) {
      sidebarOverlay.addEventListener('click', () => {
        this.closeFloatingLeftSidebar();
      });
    }
    mediaSizes.addEventListener('resize', () => {
      this.adjustChatPatternBackground();
    });
    const onPeerChanging = (chat) => {
      this.saveChatPosition(chat);
    };
    const onPeerChanged = () => {
      this.addEventListener('peer_changing', onPeerChanging, {once: true});
    };
    this.addEventListener('peer_changed', onPeerChanged);
    // * prefetch some data
    this.addEventListener('peer_changed', () => {
      this.managers.appReactionsManager.getPaidReactionPrivacy();
    }, {once: true});
    rootScope.addEventListener('theme_changed', () => {
      // When the active chat pins its own per-chat theme/wallpaper it re-publishes its own
      // day/night variant via Chat._handleBackgrounds.
      if(this.chat?.currentTheme || this.chat?.currentWallPaper) {
        return;
      }
      this.applyCurrentTheme({
        broadcastEvent: true,
        noSetTheme: true,
        skipAnimation: true
      });
    });
    rootScope.addEventListener('choosing_sticker', (choosing) => {
      this.setChoosingStickerTyping(!choosing);
    });
    rootScope.addEventListener('peer_title_edit', ({peerId, threadId}) => {
      if(this.chat?.peerId === peerId && !threadId && this.tabId !== undefined) {
        this.overrideHash(peerId);
      }
    });
    this.activeTypingKeys = new Set();
    rootScope.addEventListener('peer_typings', ({peerId, threadId, typings}) => {
      const typingKey = threadId ? `${peerId}_${threadId}` : `${peerId}`;
      if(typings?.length) {
        this.activeTypingKeys.add(typingKey);
      } else {
        this.activeTypingKeys.delete(typingKey);
      }
      const chat = this.chat;
      if(
        !chat ||
        chat.peerId !== peerId ||
        overlayCounter.isOverlayActive ||
        (mediaSizes.activeScreen === ScreenSize.mobile && this.tabId !== APP_TABS.CHAT)
      ) {
        return;
      }
      const typing = typings.find((typing) => typing.action._ === 'sendMessageEmojiInteraction');
      if(typing?.action?._ === 'sendMessageEmojiInteraction') {
        const action = typing.action;
        const bubble = chat.bubbles.getBubble(peerId, typing.action.msg_id);
        if(bubble && bubble.classList.contains('emoji-big') && getVisibleRect(bubble, chat.bubbles.scrollable.container)) {
          const stickerWrapper = bubble.querySelector('.media-sticker-wrapper:not(.bubble-hover-reaction-sticker):not(.reaction-sticker)');
          const data = JSON.parse(action.interaction.data);
          data.a.forEach((a) => {
            setTimeout(() => {
              simulateClickEvent(stickerWrapper);
            }, a.t * 1000);
          });
          this.managers.appMessagesManager.setTyping(peerId, {
            _: 'sendMessageEmojiInteractionSeen',
            emoticon: action.emoticon
          });
        }
      }
    });
    rootScope.addEventListener('message_error', ({peerId, error}) => {
      if(error.type.includes('SLOWMODE_WAIT')) {
        const time = +error.type.split('_').pop();
        confirmationPopup({
          titleLangKey: 'Slowmode',
          peerId,
          descriptionLangKey: 'SlowModeHint',
          descriptionLangArgs: [wrapSlowModeLeftDuration(time)],
          button: {
            langKey: 'OK',
            isCancel: true
          }
        });
      }
    });
    rootScope.addEventListener('ephemeral_send_error', ({retryId}) => {
      const retry = anchorCallback(() => {
        hideToast();
        this.managers.appMessagesManager.retryEphemeralMessage(retryId).catch(noop);
      });
      retry.append(i18n('Ephemeral.Retry'));
      const content = document.createDocumentFragment();
      content.append(i18n('Ephemeral.SendFailed'), ' ', retry);
      toast(content, undefined, 6000);
    });
    rootScope.addEventListener('ephemeral_send_blocked', ({reason}) => {
      toastNew({
        langPackKey: reason === 'ambiguous' ?
          'Ephemeral.CommandAmbiguous' :
          'Ephemeral.SendUnavailable'
      });
    });
    rootScope.addEventListener('file_speed_limited', ({increaseTimes, isUpload}) => {
      const {hide} = showChatToast({
        icon: 'premium_speed',
        title: i18n(isUpload ? 'UploadSpeedLimited' : 'DownloadSpeedLimited'),
        textElement: i18n(isUpload ? 'Chat.UploadLimit.Text' : 'Chat.DownloadLimit.Text', [
          anchorCallback(() => {
            hide();
            PopupPremium.show({feature: 'faster_download'});
          }),
          increaseTimes
        ]),
        duration: 10000
      });
    });
    // remove scroll listener when setting chat to tray
    this.addEventListener('chat_changing', ({to}) => {
      this.toggleChatGradientAnimation(to);
    });
    rootScope.addEventListener('service_notification', (update) => {
      confirmationPopup({
        button: {langKey: 'OK', isCancel: true},
        description: wrapRichText(update.message)
      });
    });
    rootScope.addEventListener('payment_sent', async({peerId, mid, receiptMessage}) => {
      const message = await this.managers.appMessagesManager.getMessageByPeer(peerId, mid);
      if(!message) {
        return;
      }
      const action = receiptMessage.action;
      toastNew({
        langPackKey: 'PaymentInfoHint',
        langPackArguments: [
          paymentsWrapCurrencyAmount(action.total_amount, action.currency),
          wrapEmojiText(message.media.title)
        ]
      });
    });
    useLockScreenShortcut();
    window.onSpoilerClick = (e) => {
      const spoiler = findUpClassName(e.target, 'spoiler');
      const parentElement = findUpClassName(spoiler, 'spoilers-container') || spoiler.parentElement;
      if(parentElement.querySelector('.message-spoiler-overlay')) {
        return;
      }
      const className = 'is-spoiler-visible';
      const isVisible = parentElement.classList.contains(className);
      if(!isVisible) {
        cancelEvent(e);
        if(CLICK_EVENT_NAME !== 'click') {
          window.addEventListener('click', cancelEvent, {capture: true, once: true});
        }
      }
      const duration = 400 / 2;
      const showDuration = 5000;
      const useRafs = !isVisible ? 2 : 0;
      if(useRafs) {
        parentElement.classList.add('will-change');
      }
      const spoilerTimeout = parentElement.dataset.spoilerTimeout;
      if(spoilerTimeout !== null) {
        clearTimeout(+spoilerTimeout);
        delete parentElement.dataset.spoilerTimeout;
      }
      SetTransition({
        element: parentElement,
        className,
        forwards: true,
        duration,
        onTransitionEnd: () => {
          parentElement.dataset.spoilerTimeout = '' + window.setTimeout(() => {
            SetTransition({
              element: parentElement,
              className,
              forwards: false,
              duration,
              onTransitionEnd: () => {
                parentElement.classList.remove('will-change');
                delete parentElement.dataset.spoilerTimeout;
              }
            });
          }, showDuration);
        },
        useRafs
      });
    };
    window.onFormattedDateClick = async(element, e) => {
      cancelEvent(e);
      const bubble = findUpClassName(element, 'bubble');
      if(!bubble) {
        return;
      }
      const {mid, peerId} = bubble.dataset;
      const message = apiManagerProxy.getMessageByPeer(peerId.toPeerId(), +mid);
      const canForward = await this.managers.appMessagesManager.canForward(message);
      const entity = ENTITY_ELEMENT_MAP.get(element);
      const timestamp = entity.date;
      const date = new Date(timestamp * 1000);
      const dateElement = formatDate(date, {withTime: true});
      const text = dateElement.textContent;
      const buttons = [{
        icon: 'calendar',
        regularText: dateElement,
        onClick: () => {}
      }, {
        icon: 'copy',
        text: 'FormattedDate.CopyDate',
        onClick: () => {
          copyTextToClipboard(text);
          toastNew({langPackKey: 'FormattedDate.DateCopied'});
        }
      }, canForward && {
        icon: 'scheduled',
        text: 'Chat.Send.SetReminder',
        onClick: () => {
          showDatePickerPopup({
            initDate: date,
            withTime: true,
            onPick: (_timestamp) => {
              this.managers.appMessagesManager.forwardMessages({
                peerId: rootScope.myId,
                scheduleDate: _timestamp,
                mids: [message.mid],
                fromPeerId: message.peerId
              });
              const {hide} = showChatToast({
                icon: 'saved',
                textElement: i18n('ReminderScheduled', [
                  anchorCallback(() => {
                    hide();
                    this.openScheduled(rootScope.myId);
                  })
                ]),
                duration: 5000
              });
            }
          });
        }
      }];
      const menu = ButtonMenuSync({buttons: buttons.filter(Boolean)});
      menu.classList.add('contextmenu');
      getOverlayRoot().append(menu);
      positionMenu(e, menu);
      contextMenuController.openBtnMenu(menu, () => {
        setTimeout(() => {
          menu.remove();
        }, 300);
      });
    };
    // Hover-to-play stickers — follow the active window so it still works in a Document PiP window
    bindActiveWindowListener((w) => w.document, 'mousemove', (e) => {
      const mediaStickerWrapper = findUpClassName(e.target, 'media-sticker-wrapper');
      if(
        !mediaStickerWrapper ||
        mediaStickerWrapper.classList.contains('custom-emoji') ||
        findUpClassName(e.target, 'emoji-big')
      ) {
        return;
      }
      const animations = animationIntersector.getAnimations(mediaStickerWrapper);
      animations?.forEach((animationItem) => {
        const {liteModeKey, animation} = animationItem;
        if(!liteModeKey || !animation?.paused || liteMode.isAvailable(liteModeKey)) {
          return;
        }
        if(animation instanceof LottiePlayer) {
          animation.playOrRestart();
        } else {
          animation.play();
        }
      });
    });
    rootScope.addEventListener('sticker_updated', ({type, faved, limitReached}) => {
      if(type === 'faved') {
        if(faved && limitReached) {
          this.showLimitReplacedToast('favedStickers', 'LimitReachedFavoriteStickersSubtitle', 'LimitReachedFavoriteStickersSubtitlePremium');
          return;
        }
        toastNew({
          langPackKey: faved ? 'AddedToFavorites' : 'RemovedFromFavorites'
        });
      } else if(!faved) {
        toastNew({
          langPackKey: 'RemovedFromRecent'
        });
      }
    });
    rootScope.addEventListener('gif_updated', ({saved, limitReached}) => {
      if(saved && limitReached) {
        this.showLimitReplacedToast('gifs', 'LimitReachedFavoriteGifsSubtitle', 'LimitReachedFavoriteGifsSubtitlePremium');
        return;
      }
      toastNew({langPackKey: saved ? 'GifSavedHint' : 'RemovedGIFFromFavorites'});
    });
    apiManagerProxy.addEventListener('notificationBuild', async(options) => {
      if('message' in options) {
        const {accountNumber} = options;
        const managers = createProxiedManagersForAccount(accountNumber);
        const isForum = await managers.appPeersManager.isForum(options.message.peerId);
        const threadId = getMessageThreadId(options.message, {isForum});
        const isCurrentAccount = !accountNumber || accountNumber === getCurrentAccount();
        const isForeground = !idleController.isIdle &&
          !document.hidden &&
          (typeof document.hasFocus !== 'function' || document.hasFocus());
        if(
          isCurrentAccount &&
          this.chat?.peerId === options.message.peerId &&
          this.chat?.threadId === threadId &&
          isForeground
        ) {
          return;
        }
      }
      uiNotificationsManager.buildNotificationQueue(options);
    });
    if(typeof BroadcastChannel === 'function') {
      try {
        this.notificationOpenChannel?.close();
        this.notificationOpenChannel = new BroadcastChannel('ugram_notification_open');
        this.notificationOpenChannel.onmessage = (event) => {
          const payload = event?.data;
          if(!payload || typeof payload !== 'object') {
            return;
          }
          if(Number(payload.accountNumber) !== getCurrentAccount()) {
            return;
          }
          if(payload.story && payload.peerId) {
            this.openStoriesForPeer(payload.peerId, payload.storyId);
            return;
          }
          if(payload.peerId) {
            void this.setInnerPeer({
              peerId: payload.peerId,
              lastMsgId: payload.lastMsgId,
              threadId: payload.threadId
            });
          }
        };
      } catch(_err) {}
    }
    this.addEventListener('peer_changed', async({peerId}) => {
      document.body.classList.toggle('has-chat', !!peerId);
      emojiAnimationContainer.textContent = '';
      this.overrideHash(peerId);
      apiManagerProxy.updateTabState('chatPeerIds', this.chats.map((chat) => chat.peerId).filter(Boolean));
    });
    this.chatPositions = {};
    if(IS_CALL_SUPPORTED || IS_GROUP_CALL_SUPPORTED) {
      this.topbarCall = createTopbarCall(managers);
      this.columnEl.append(this.topbarCall.container);
    }
    this.chatAudio = createChatAudio(this, managers);
    this.columnEl.append(this.chatAudio.container);
    this.audioAssetPlayer = new AudioAssetPlayer({
      message_sent: 'message_sent.mp3'
    });
    rootScope.addEventListener('message_sent', () => {
      const [appSettings] = useAppSettings();
      if(!appSettings.notifications.sentMessageSound) {
        return;
      }
      const currentTab = apiManagerProxy.getTabState();
      const accountOtherTabs = apiManagerProxy.getAllTabStates().filter(
        (tab) => tab.accountNumber === currentTab.accountNumber && tab.id !== currentTab.id
      );
      if(
        !currentTab.idleStartTime ||
        accountOtherTabs.every((tab) => (tab.idleStartTime || Infinity) < currentTab.idleStartTime)
      ) {
        this.audioAssetPlayer.playWithThrottle({name: 'message_sent', volume: 0.2}, 300);
      }
    });
    if(IS_CALL_SUPPORTED) {
      callsController.addEventListener('instance', ({instance}) => {
        const popup = PopupElement.createPopup(PopupCall, instance);
        instance.addEventListener('acceptCallOverride', () => {
          return this.discardCurrentCall(instance.interlocutorUserId.toPeerId(), 'Call', undefined, instance)
            .then(() => {
              callsController.dispatchEvent('accepting', instance);
              return true;
            })
            .catch(() => false);
        });
        popup.addEventListener('close', () => {
          const currentCall = callsController.currentCall;
          if(currentCall && currentCall !== instance && !instance.wasTryingToJoin) {
            instance.hangUp('phoneCallDiscardReasonBusy');
          }
        }, {once: true});
        popup.show();
      });
      callsController.addEventListener('incompatible', async(userId) => {
        toastNew({
          langPackKey: 'VoipPeerIncompatible',
          langPackArguments: [
            await wrapPeerTitle({peerId: userId.toPeerId()})
          ]
        });
      });
    }
    // ! do not remove this line
    singleInstance.activateInstance();
    const setAuthorized = () => {
      telegramMeWebManager.setAuthorized(true);
    };
    // ! THANKS TO CHROMIUM DEVELOPERS FOR THIS BUG
    // ! https://issues.chromium.org/issues/328755781
    if(IS_CHROMIUM) {
      bindActiveWindowListener((w) => w.document, 'visibilitychange', () => {
        const doc = getAppWindow().document;
        if(doc.hidden) {
          return;
        }
        const canvases = Array.from(doc.querySelectorAll('canvas'));
        canvases.forEach((canvas) => {
          if(canvas.dataset.offscreen) {
            return;
          }
          let context;
          try {
            context = canvas.getContext('2d');
          } catch{}
          if(!context) {
            return;
          }
          const oldFillStyle = context.fillStyle;
          context.fillStyle = 'transparent';
          context.fillRect(0, 0, 1, 1);
          context.fillStyle = oldFillStyle;
        });
        lottieLoader.nudgeOffscreenPlayers();
      });
    }
    setInterval(setAuthorized, ONE_DAY);
    setAuthorized();
    this.managers.appReactionsManager.getSavedReactionTags().then((tags) => {
      savedReactionTags.splice(0, savedReactionTags.length, ...tags);
    });
    this.onHashChange(true);
    this.attachKeydownListener();
    initDesktopShortcuts({
      requireTrusted: true,
      isOverlayActive: () => !!overlayCounter.isOverlayActive || !!appNavigationController.findItemByType('popup'),
      onOpenSearch: () => {
        appSidebarLeft.openGlobalSearch();
      },
      onSearchInChat: () => {
        if(this.chat?.peerId) {
          this.chat.initSearch();
          return;
        }
        appSidebarLeft.openGlobalSearch();
      },
      onOpenSavedMessages: () => {
        if(!this.myId || this.chat?.peerId === this.myId) {
          return;
        }
        void this.setPeer({peerId: this.myId});
      },
      onOpenSettings: () => {
        appSidebarLeft.openSettingsTab();
      },
      onOpenContacts: () => {
        appSidebarLeft.openContactsTab();
      },
      onCloseActive: () => {
        const topItem = appNavigationController.navigations[appNavigationController.navigations.length - 1];
        if(
          (overlayCounter.isOverlayActive || appNavigationController.findItemByType('popup')) &&
          topItem &&
          topItem.type !== 'global-search-focus' &&
          appNavigationController.canCloseOnEscape() &&
          (topItem.onEscape ? topItem.onEscape() : true)
        ) {
          appNavigationController.back(topItem.type);
          return true;
        }
        if(this.chat?.peerId) {
          if(this.chats.length > 1) {
            this.chat.pop();
          } else if(appNavigationController.findItemByType('im')) {
            appNavigationController.back('im');
          } else {
            void this.setPeer({});
          }
          return true;
        }
        return false;
      },
      onNavigateChat: (direction) => {
        void this.managers.dialogsStorage.getNextDialog(
          this.chat?.peerId,
          direction === 'next',
          appDialogsManager.filterId,
          appDialogsManager.xd?.getShownPeerIds()
        ).then((dialog) => {
          if(dialog) {
            void this.setPeer({peerId: dialog.peerId});
          }
        });
      }
    });
    this.attachCopyListener();
    this.handleAutologinDomains();
    this.handlePeerColors();
    this.checkForShare();
    this.init();
  }
}

Object.assign(
  AppImManager.prototype,
  webAppsAndAuthMethods,
  callMethods,
  listenersAndDndMethods,
  openAndBackgroundMethods,
  chatSwitchingMethods,
  typingAndStatusMethods
);

const appImManager = new AppImManager();
setAppImManager(appImManager);
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.appImManager = appImManager);
export default appImManager;
