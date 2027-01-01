import {hostEvents, HOST_EVENTS} from '@/host';
import {ChatType} from '@components/chat/chatType';
import PopupNewMedia from '@components/popups/newMedia';
import PopupElement from '@components/popups';
import {toastNew} from '@components/toast';
import MEDIA_MIME_TYPES_SUPPORTED from '@environment/mediaMimeTypesSupport';
import {isConvertibleMov} from '@helpers/movToVideo';
import confirmationPopup from '@components/confirmationPopup';
import copy from '@helpers/object/copy';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import {SETTINGS_INIT} from '@config/state';
import themeController from '@helpers/themeController';
import appDialogsManager from '@lib/appDialogsManager';
import getFileMimeType from '@helpers/files/getFileMimeType';
import showForwardPopup from '@components/popups/forward';
import PopupGiftPremium from '@components/popups/giftPremium';
import appDownloadManager from '@lib/appDownloadManager';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import PaidMessagesInterceptor, {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import {
  getInaccessibleChatLangKey,
  isInaccessibleChatError,
  isPeerForbidden
} from '@lib/appImManager/shared';
import backend from '@backend';

export const openAndBackgroundMethods = {
  adjustChatPatternBackground() {
    this.appChatBackground.resize();
  },

  async checkForShare() {
    const share = await backend.session.consumePendingShare();
    if(share) {
      showForwardPopup(undefined, async(peerId, threadId) => {
        await this.setPeer({peerId, threadId});
        if(share.files?.length) {
          let foundMedia = false;
          for(const file of share.files) {
            if(MEDIA_MIME_TYPES_SUPPORTED.has(getFileMimeType(file)) || await isConvertibleMov(file)) {
              foundMedia = true;
              break;
            }
          }
          PopupElement.createPopup(PopupNewMedia, this.chat, share.files, foundMedia ? 'media' : 'document');
        } else {
          const preparedPaymentResult = await PaidMessagesInterceptor.prepareStarsForPayment({messageCount: 1, peerId});
          if(preparedPaymentResult === PAYMENT_REJECTED) {
            throw new Error();
          }
          backend.messages.sendText({peerId, text: share.text, confirmedPaymentResult: preparedPaymentResult});
        }
      });
    }
  },

  openUrl(url, newWindowIfNoClick) {
    const {url: wrappedUrl, onclick} = wrapUrl(url);
    if(!onclick) {
      if(newWindowIfNoClick) {
        safeWindowOpen(wrappedUrl);
      }
      return;
    }
    const a = document.createElement('a');
    a.href = wrappedUrl;
    return window[onclick](a);
  },

  async open(options) {
    const community = !options.peerId.isUser() ?
      backend.chats.peekChat(options.peerId.toChatId()) :
      undefined;
    return this.op(Object.assign({}, options, {
      peer: community ||
        backend.peers.peekPeer(options.peerId) ||
        (await backend.peers.getPeer(options.peerId))
    }));
  },

  async op(options) {
    if(!options.peer) {
      return;
    }
    if(backend.model.peer.isCommunity(options.peer) && !backend.model.peer.isForbidden(options.peer)) {
      const {CommunityForumTab} = await import('@components/forumTab/communityForumTab');
      return appDialogsManager.toggleForumTabByPeerId(options.peer.id.toPeerId(true), true, false, CommunityForumTab);
    }
    const isUser = backend.model.peer.isUser(options.peer);
    const isChannel = backend.model.peer.isChannel(options.peer) && !backend.model.peer.isForbidden(options.peer);
    let peerId = options.peer.id.toPeerId(!isUser);
    const keys = [
      'commentId',
      'lastMsgId',
      'threadId'
    ];
    const channelId = isChannel ? options.peer.id : undefined;
    const isForum = backend.model.peer.isForum(options.peer);
    const isBotforum = isUser && backend.model.peer.isBotForumView(options.peer);
    await Promise.all(keys.map(async(key) => {
      options[key] && (options[key] = await backend.messages.generateMessageId(options[key], channelId));
    }));
    const migratedPeerId = backend.model.peer.migratedToPeerId(options.peer);
    if(migratedPeerId) {
      const channelId = migratedPeerId.toChatId();
      options.peer = await backend.chats.getChat(channelId);
      peerId = migratedPeerId;
    }
    let {commentId, threadId, lastMsgId} = options;
    // open forum tab
    if(!commentId && !threadId && !lastMsgId && isForum) {
      appDialogsManager.toggleForumTabByPeerId(peerId, true, true);
      return;
    }
    if(isBotforum && this.chat.peerId !== peerId) {
      appDialogsManager.toggleForumTabByPeerId(peerId, true);
    }
    // handle t.me/username/thread or t.me/username/messageId
    if(lastMsgId && !threadId) {
      if(isForum) {
        const message = await backend.messages.reloadMessage(peerId, lastMsgId);
        if(message) {
          threadId = options.threadId = backend.model.message.threadId(message, {isForum});
        } else {
          threadId = options.threadId = lastMsgId;
          lastMsgId = options.lastMsgId = undefined;
        }
      } else if(isBotforum) {
        const topic = await backend.dialogs.getForumTopicById(peerId, lastMsgId);
        if(topic) {
          threadId = options.threadId = lastMsgId;
          lastMsgId = options.lastMsgId = undefined;
        }
      }
    }
    if(options.call) {
      await backend.calls.announceCall(options.call);
    }
    if(threadId) {
      return this.openThread(Object.assign({}, options, {peerId}));
    } else if(commentId) {
      return this.openComment({
        peerId,
        msgId: lastMsgId,
        commentId
      });
    }
    return this.setInnerPeer(Object.assign({}, options, {peerId}));
  },

  openPremiumBot() {
    return backend.session.getAppConfig().then((appConfig) => {
      return this.openUsername({userName: appConfig.premium_bot_username});
    });
  },

  openUsername(options) {
    const {userName} = options;
    return backend.usernames.resolve({username: userName}).then((peer) => {
      return this.op(Object.assign({peer}, options));
    }, (err) => {
      if(err.type === 'USERNAME_NOT_OCCUPIED') {
        toastNew({langPackKey: 'NoUsernameFound'});
      } else if(err.type === 'USERNAME_INVALID') {
        toastNew({langPackKey: 'Alert.UserDoesntExists'});
      }
    });
  },

  isPeerForbidden(peerId) {
    return isPeerForbidden(peerId);
  },

  getInaccessibleChatLangKey(peerId, isDiscussion = false) {
    return getInaccessibleChatLangKey(peerId, isDiscussion);
  },

  handleDiscussionAccessError(err, peerId, includeMsgIdInvalid = true, isDiscussion = true) {
    if(!isInaccessibleChatError(err, includeMsgIdInvalid)) {
      return false;
    }
    toastNew({langPackKey: this.getInaccessibleChatLangKey(peerId, isDiscussion)});
    return true;
  },

  /**
   * Opens thread when peerId of discussion group is known
   */
  async openThread(options) {
    if(this.isPeerForbidden(options.peerId)) {
      toastNew({langPackKey: this.getInaccessibleChatLangKey(options.peerId, true)});
      return;
    }
    try {
      const peer = await backend.peers.get(options.peerId);
      if(backend.model.peer.isForum(peer) || backend.model.peer.isBotForumView(peer)) {
        await backend.dialogs.getForumTopicOrReload(options.peerId, options.threadId);
        return await this.setInnerPeer(options);
      }
      const message = await backend.messages.reloadMessage(options.peerId, options.threadId);
      if(this.isPeerForbidden(options.peerId)) {
        toastNew({langPackKey: this.getInaccessibleChatLangKey(options.peerId, true)});
        return;
      }
      if(!message) {
        options.lastMsgId = undefined;
      }
      return await this.setInnerPeer(Object.assign({}, options, {type: ChatType.Discussion}));
    } catch(err) {
      if(this.handleDiscussionAccessError(err, options.peerId, true, true)) {
        return;
      }
      throw err;
    }
  },

  /**
   * Opens comment directly from original channel
   */
  async openComment(options) {
    try {
      const message = await backend.threads.getDiscussion(options.peerId, options.msgId);
      if(!message || this.isPeerForbidden(message.peerId)) {
        toastNew({langPackKey: this.getInaccessibleChatLangKey(message?.peerId, true)});
        return;
      }
      return await this.openThread({
        peerId: message.peerId,
        lastMsgId: options.commentId,
        threadId: message.mid
      });
    } catch(err) {
      if(this.handleDiscussionAccessError(err, undefined, true, true)) {
        return;
      }
      throw err;
    }
  },

  setCurrentBackground(broadcastEvent = false, skipAnimation) {
    const theme = themeController.getTheme();
    const themeSettings = themeController.getThemeSettings(theme);
    const slug = themeSettings?.wallpaper?.slug;
    if(slug) {
      const defaultTheme = SETTINGS_INIT.themes.find((t) => t.name === theme.name);
      return Promise.resolve(ChatBackgroundStore.getBackground({
        slug,
        appDownloadManager
      })).then(() => {
        return this.setBackground(broadcastEvent, skipAnimation);
      }, () => {
        theme.settings = copy(defaultTheme.settings);
        return this.setCurrentBackground(true);
      });
    }
    return this.setBackground(broadcastEvent, skipAnimation);
  },

  setBackground(broadcastEvent = true, skipAnimation) {
    this.log('setBackground', broadcastEvent, skipAnimation);
    return this.appChatBackground.setBackground({
      transition: skipAnimation ? 'instant' : 'fade'
    }).then(() => {
      if(broadcastEvent) {
        hostEvents.emit(HOST_EVENTS.BACKGROUND_CHANGE);
      }
    });
  },

  applyCurrentTheme({slug, backgroundUrl, broadcastEvent, noSetTheme, skipAnimation} = {}) {
    if(backgroundUrl) {
      ChatBackgroundStore.setBackgroundUrlToCache({slug, url: backgroundUrl});
    }
    !noSetTheme && themeController.setTheme();
    return this.setCurrentBackground(broadcastEvent === undefined ? !!slug : broadcastEvent, skipAnimation);
  },

  giftPremium(peerId) {
    backend.payments.getPremiumGiftCodeOptions().then((giftCodeOptions) => {
      new PopupGiftPremium(peerId, giftCodeOptions.filter((option) => option.users === 1 && option.currency !== backend.constants.virtualCurrency));
    });
  },

  requestPhone(peerId) {
    return confirmationPopup({
      titleLangKey: 'ShareYouPhoneNumberTitle',
      button: {
        langKey: 'OK'
      },
      descriptionLangKey: 'AreYouSureShareMyContactInfoBot'
    }).then(() => {
      return backend.messages.sendContact({peerId, contactPeerId: backend.session.peekMyId()});
    });
  },

  async initGifting() {
    const appConfig = await backend.session.getAppConfig();
    const user = await backend.usernames.resolve({username: appConfig.premium_bot_username});
    const peerId = user.id.toPeerId(false);
    backend.messages.sendText({peerId, text: '/gift'});
    this.setInnerPeer({peerId});
  }
};
