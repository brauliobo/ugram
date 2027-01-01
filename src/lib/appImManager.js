import {canForwardMessage} from '@/ui/messages/permissions';
import animationIntersector from '@components/animationIntersector';
import appSidebarLeft from '@components/sidebarLeft';
import mediaSizes, {ScreenSize} from '@helpers/mediaSizes';
import {bindActiveWindowListener, getAppWindow, getOverlayRoot} from '@helpers/appWindow';
import {logger, LogTypes} from '@lib/logger';
import SetTransition from '@components/singleTransition';
import useHeavyAnimationCheck from '@hooks/useHeavyAnimationCheck';
import {MOUNT_CLASS_TO} from '@config/debug';
import appNavigationController from '@components/appNavigationController';
import {i18n} from '@lib/langPack';
import cancelEvent from '@helpers/dom/cancelEvent';
import PopupElement from '@components/popups';
import singleInstance from '@lib/singleInstance';
import {hideToast, toast, toastNew} from '@components/toast';
import {formatDate} from '@helpers/date';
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
import CacheStorageController from '@lib/files/cacheStorage';
import themeController from '@helpers/themeController';
import {initDesktopShortcuts} from '@lib/desktopShortcuts';
import overlayCounter from '@helpers/overlayCounter';
import appDialogsManager from '@lib/appDialogsManager';
import idleController from '@helpers/idleController';
import EventListenerBase from '@helpers/eventListenerBase';
import callsController from '@lib/calls/callsController';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import findUpClassName from '@helpers/dom/findUpClassName';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {AppBackgroundTab} from '@components/vueTabs/chatBackgroundModel';
import liteMode from '@helpers/liteMode';
import LottiePlayer from '@lib/lottie/lottiePlayer';
import internalLinkProcessor from '@lib/internalLinkProcessor';
import lottieLoader from '@lib/lottie/lottieLoader';
import {emojiAnimationContainer} from '@components/wrappers/stickerAnimation';
import {savedReactionTags} from '@components/chat/reactions';
import {wrapSlowModeLeftDuration} from '@components/wrappers/wrapDuration';
import showChatToast from '@components/chat/chatToast';
import anchorCallback from '@helpers/dom/anchorCallback';
import backend, {BACKEND_EVENTS} from '@backend';
import {BackendErrorKind, JoinChatBotResultKind, TypingActionKind} from '@backend/model';
import PopupPremium from '@components/popups/premium';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import useLockScreenShortcut from '@hooks/useLockScreenShortcut';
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
import {APP_TABS, MAX_CACHED_CHATS} from '@lib/appImManager/shared';
import {createConstructorHandlers} from '@lib/appImManager/constructorHandlers';
import {webAppsAndAuthMethods} from '@lib/appImManager/webAppsAndAuth';
import {callMethods} from '@lib/appImManager/calls';
import {listenersAndDndMethods} from '@lib/appImManager/listenersAndDnd';
import {openAndBackgroundMethods} from '@lib/appImManager/openAndBackground';
import {chatSwitchingMethods} from '@lib/appImManager/chatSwitching';
import {typingAndStatusMethods} from '@lib/appImManager/typingAndStatus';
import host, {HOST_EVENTS} from '@/host';

export {APP_TABS, MAX_CACHED_CHATS};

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
    return backend.session.peekMyId();
  }

  get chat() {
    return this.chats[this.chats.length - 1];
  }

  showLimitReplacedToast(limitKey, subtitleKey, subtitlePremiumKey) {
    if(backend.session.peekPremium()) {
      toastNew({langPackKey: subtitlePremiumKey});
      return;
    }
    backend.session.getLimits({premium: true}).then((limits) => {
      toastNew({
        langPackKey: subtitleKey,
        langPackArguments: [
          anchorCallback(() => {
            hideToast();
            PopupPremium.show({feature: 'double_limits'});
          }),
          limits[limitKey]
        ]
      });
    });
  }

  startNotifications() {
    uiNotificationsManager.constructAndStartAll();
    host.push.onNotificationBuild(async(options) => {
      if('message' in options) {
        const {accountNumber} = options;
        const isForum = backend.model.peer.isForum(await backend.forAccount(accountNumber).peers.get(options.message.peerId));
        const threadId = backend.model.message.threadId(options.message, {isForum});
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
  }

  construct() {
    internalLinkProcessor.construct();
    if(backend.supports('account.notificationsExtra')) this.startNotifications();
    appMediaPlaybackController.construct();
    this.log = logger('IM', LogTypes.Log | LogTypes.Warn | LogTypes.Debug | LogTypes.Error);
    this.backgroundPromises = {};
    // Pre-cache the bundled wallpaper svg for every base entry — multiple base themes
    // can reference the same `pattern` slug, so we dedupe via the cache itself.
    backend.model.localSettings.defaults().themes.forEach((theme) => {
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
    this.scheduleStandbyChatPrewarm();
    appNavigationController.onHashChange = this.onHashChange;
    this.setSettings();
    backend.events.on(BACKEND_EVENTS.SETTINGS_UPDATED, this.setSettings);
    host.events.on(HOST_EVENTS.JOIN_CONFERENCE, (input) => void this.joinConference(input).catch(noop));
    const onPremiumToggle = (isPremium) => {
      if(document.body.classList.contains('is-premium') === isPremium) {
        return;
      }
      document.body.classList.toggle('is-premium', isPremium);
      this.dispatchEvent('premium_toggle', isPremium);
    };
    backend.events.on(BACKEND_EVENTS.PREMIUM_TOGGLE, onPremiumToggle);
    backend.events.on(BACKEND_EVENTS.JOIN_CHAT_WEBVIEW_DECISION, (update) => {
      const decision = backend.model.chatInvite.joinWebViewDecisionDetails(update);
      const flow = this.joinChatFlowsByQueryId.get(String(decision.queryId));
      if(!flow) {
        return;
      }
      const resultKind = backend.model.chatInvite.joinBotResultKind(decision.result);
      if(resultKind === JoinChatBotResultKind.WEB_VIEW) {
        if(!flow.isWebAppOpen) {
          flow.pendingWebViewUrl = decision.url;
        }
        return;
      }
      const hadOpenWebApp = flow.isWebAppOpen;
      this.closeJoinChatFlow(flow);
      const peerId = decision.peerId;
      const peer = backend.peers.peek(peerId);
      const isBroadcast = backend.model.peer.isBroadcast(peer) && !backend.model.peer.isForbidden(peer);
      const langPackKey = resultKind === JoinChatBotResultKind.APPROVED ?
        (isBroadcast ? 'GroupRequestApprovedChannel' : 'GroupRequestApproved') :
        resultKind === JoinChatBotResultKind.DECLINED ?
          (isBroadcast ? 'GroupRequestDeclinedChannel' : 'GroupRequestDeclined') :
          (isBroadcast ? 'GroupRequestSentChannel' : 'GroupRequestSent');
      toastNew({langPackKey});
      if(hadOpenWebApp && resultKind === JoinChatBotResultKind.APPROVED && peer) {
        // `open` (not `setInnerPeer`) so a forum lands on its topics tab, like PopupJoinChatInvite
        void this.open({peerId});
      }
    });
    if(backend.supports('session.premium')) {
      onPremiumToggle(backend.session.peekPremium());
      backend.session.getPremium().then(onPremiumToggle);
    }
    useHeavyAnimationCheck(() => {
      animationIntersector.setOnlyOnePlayableGroup('lock');
      animationIntersector.checkAnimations2(true);
    }, () => {
      animationIntersector.setOnlyOnePlayableGroup();
      animationIntersector.checkAnimations2(false);
    });
    themeController.AppBackgroundTab = AppBackgroundTab;
    themeController.appChatBackground = appChatBackground;
    if(IS_FIREFOX && host.tabs.peekPreviousAppVersion() && compareVersion(host.tabs.peekPreviousAppVersion(), '1.4.3') === -1) {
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
    if(backend.supports('reactions.paid')) {
      this.addEventListener('peer_changed', () => backend.reactions.getPaidPrivacy(), {once: true});
    }
    host.events.on(HOST_EVENTS.THEME_CHANGED, () => {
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
    host.events.on(HOST_EVENTS.CHOOSING_STICKER, (choosing) => {
      this.setChoosingStickerTyping(!choosing);
    });
    backend.events.on(BACKEND_EVENTS.PEER_TITLE_EDIT, ({peerId, threadId}) => {
      if(this.chat?.peerId === peerId && !threadId && this.tabId !== undefined) {
        this.overrideHash(peerId);
      }
    });
    this.activeTypingKeys = new Set();
    backend.events.on(BACKEND_EVENTS.PEER_TYPINGS, ({peerId, threadId, typings}) => {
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
      const typing = typings.find((typing) => backend.model.message.typingActionKind(typing.action) === TypingActionKind.EMOJI_INTERACTION);
      if(typing) {
        const details = backend.model.message.typingActionDetails(typing.action);
        const bubble = chat.bubbles.getBubble(peerId, details.messageId);
        if(bubble && bubble.classList.contains('emoji-big') && getVisibleRect(bubble, chat.bubbles.scrollable.container)) {
          const stickerWrapper = bubble.querySelector('.media-sticker-wrapper:not(.bubble-hover-reaction-sticker):not(.reaction-sticker)');
          const data = JSON.parse(details.interactionData);
          data.a.forEach((a) => {
            setTimeout(() => {
              simulateClickEvent(stickerWrapper);
            }, a.t * 1000);
          });
          backend.messages.setTyping({
            peerId,
            action: backend.model.input.typingAction(TypingActionKind.EMOJI_INTERACTION_SEEN, {
              emoticon: details.emoticon
            })
          });
        }
      }
    });
    backend.events.on(BACKEND_EVENTS.MESSAGE_ERROR, ({peerId, error}) => {
      if(backend.model.error.kind(error) === BackendErrorKind.SLOW_MODE) {
        const time = backend.model.error.retryAfterSeconds(error);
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
    backend.events.on(BACKEND_EVENTS.SECRET_CHAT_INVITATION, async(userId) => {
      const peer = await backend.peers.get(userId.toPeerId());
      const name = backend.model.peer.title(peer);
      const open = anchorCallback(async() => {
        hideToast();
        const {openSecretChat} = await import('@components/popups/secretChat');
        openSecretChat(userId, name);
      });
      open.append(i18n('SecretChat'), ' · ', name);
      toast(open, undefined, 6000);
    });
    backend.events.on(BACKEND_EVENTS.EPHEMERAL_SEND_ERROR, ({retryId}) => {
      const retry = anchorCallback(() => {
        hideToast();
        backend.messages.retryEphemeral(retryId).catch(noop);
      });
      retry.append(i18n('Ephemeral.Retry'));
      const content = document.createDocumentFragment();
      content.append(i18n('Ephemeral.SendFailed'), ' ', retry);
      toast(content, undefined, 6000);
    });
    backend.events.on(BACKEND_EVENTS.EPHEMERAL_SEND_BLOCKED, ({reason}) => {
      toastNew({
        langPackKey: reason === 'ambiguous' ?
          'Ephemeral.CommandAmbiguous' :
          'Ephemeral.SendUnavailable'
      });
    });
    backend.events.on(BACKEND_EVENTS.FILE_SPEED_LIMITED, ({increaseTimes, isUpload}) => {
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
    backend.events.on(BACKEND_EVENTS.SERVICE_NOTIFICATION, (update) => {
      confirmationPopup({
        button: {langKey: 'OK', isCancel: true},
        description: wrapRichText(update.message)
      });
    });
    backend.events.on(BACKEND_EVENTS.PAYMENT_SENT, async({peerId, mid, receiptMessage}) => {
      const message = await backend.messages.get({peerId, messageId: mid});
      if(!message) {
        return;
      }
      const actionDetails = backend.model.message.actionDetails(receiptMessage);
      toastNew({
        langPackKey: 'PaymentInfoHint',
        langPackArguments: [
          paymentsWrapCurrencyAmount(actionDetails.totalAmount, actionDetails.currency),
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
      const message = backend.messages.peek(peerId.toPeerId(), +mid);
      const canForward = canForwardMessage(message);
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
              backend.messages.forward({
                peerId: backend.session.peekMyId(),
                scheduleDate: _timestamp,
                mids: [message.mid],
                fromPeerId: message.peerId
              });
              const {hide} = showChatToast({
                icon: 'saved',
                textElement: i18n('ReminderScheduled', [
                  anchorCallback(() => {
                    hide();
                    this.openScheduled(backend.session.peekMyId());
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
    backend.events.on(BACKEND_EVENTS.STICKER_UPDATED, ({type, faved, limitReached}) => {
      if(type === 'faved') {
        if(faved && limitReached) {
          this.showLimitReplacedToast('favoriteStickers', 'LimitReachedFavoriteStickersSubtitle', 'LimitReachedFavoriteStickersSubtitlePremium');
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
    backend.events.on(BACKEND_EVENTS.GIF_UPDATED, ({saved, limitReached}) => {
      if(saved && limitReached) {
        this.showLimitReplacedToast('savedGifs', 'LimitReachedFavoriteGifsSubtitle', 'LimitReachedFavoriteGifsSubtitlePremium');
        return;
      }
      toastNew({langPackKey: saved ? 'GifSavedHint' : 'RemovedGIFFromFavorites'});
    });
    this.addEventListener('peer_changed', async({peerId}) => {
      document.body.classList.toggle('has-chat', !!peerId);
      emojiAnimationContainer.textContent = '';
      this.overrideHash(peerId);
      this.updateChatPeerIdsTabState();
    });
    this.chatPositions = {};
    if(IS_CALL_SUPPORTED || IS_GROUP_CALL_SUPPORTED) {
      this.topbarCall = createTopbarCall();
      this.columnEl.append(this.topbarCall.container);
    }
    this.chatAudio = createChatAudio(this);
    this.columnEl.append(this.chatAudio.container);
    this.audioAssetPlayer = new AudioAssetPlayer({
      message_sent: 'message_sent.mp3'
    });
    backend.events.on(BACKEND_EVENTS.MESSAGE_SENT, () => {
      const [appSettings] = useAppSettings();
      if(!appSettings.notifications.sentMessageSound) {
        return;
      }
      const currentTab = host.tabs.peekState();
      const accountOtherTabs = host.tabs.peekAllStates().filter(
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
      callsController.addEventListener('rating', async(request) => {
        const {default: showCallRating} = await import('@components/popups/callRating');
        showCallRating(request);
      });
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
            instance.hangUp('busy');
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
    if(backend.supports('session.linkAuthorization')) {
      backend.session.startLinkAuthorization();
    }
    if(backend.supports('reactions.savedTags')) {
      backend.reactions.getSavedTags().then((tags) => {
        savedReactionTags.splice(0, savedReactionTags.length, ...tags);
      });
    }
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
        const hadOverlay = Boolean(overlayCounter.isOverlayActive || appNavigationController.findItemByType('popup'));
        if(appNavigationController.handleEscape({
          allowItem: (topItem) => (
            hadOverlay &&
            topItem.type !== 'global-search-focus' &&
            topItem.type !== 'im' &&
            topItem.type !== 'chat'
          )
        })) {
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
        void backend.dialogs.getNext({
          currentPeerId: this.chat?.peerId,
          forward: direction === 'next',
          folderId: appDialogsManager.filterId,
          visiblePeerIds: appDialogsManager.xd?.getShownPeerIds()
        }).then((dialog) => {
          if(dialog) {
            void this.setPeer({peerId: dialog.peerId});
          }
        });
      }
    });
    this.attachCopyListener();
    if(backend.supports('account.terms')) {
      void import('@components/popups/accountTerms').then(({checkTerms}) => checkTerms());
    }
    this.handleAutologinDomains();
    if(backend.supports('account.appearance')) this.handlePeerColors();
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
