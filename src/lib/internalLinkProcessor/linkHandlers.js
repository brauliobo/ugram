import PopupElement from '@components/popups';
import PopupSharedFolderInvite from '@components/popups/sharedFolderInvite';
import PopupJoinChatInvite from '@components/popups/joinChatInvite';
import PopupPayment from '@components/popups/payment';
import {showPickUser3Popup, showSharingPicker2Popup} from '@components/popups/pickUser';
import showStickersPopup from '@components/popups/stickers';
import {toastNew, hideToast} from '@components/toast';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import findUpClassName from '@helpers/dom/findUpClassName';
import appImManager from '@lib/appImManager';
import {INTERNAL_LINK_TYPE} from '@lib/internalLink';
import {createStoriesViewerWithPeer} from '@components/stories/viewer';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import PopupPremium from '@components/popups/premium';
import PopupBoost from '@components/popups/boost';
import PopupGiftLink from '@components/popups/giftLink';
import PopupStars from '@components/popups/stars';
import {prefetchStars} from '@stores/stars';
import {getMiddleware} from '@helpers/middleware';
import anchorCallback from '@helpers/dom/anchorCallback';
import PopupStarGiftInfo from '@components/popups/starGiftInfo';
import noop from '@helpers/noop';
import appSidebarRight from '@components/sidebarRight';
import pause from '@helpers/schedulers/pause';
import namedPromises from '@helpers/namedPromises';
import {AppMyStoriesTab} from '@components/solidJsTabs/tabs';
import showAddBotToChat from '@components/popups/addBotToChat';
import {isBarePeerMessageLink, openPeerProfile, openPeerProfileByUsername} from '@components/chat/userProfileRouting';
import backend from '@backend';
import {BackendErrorKind, ChatInviteKind, GroupCallRefKind, InvoiceKind, StickerSetRefKind} from '@backend/model';

export function createLinkHandlers(processor) {
  return {
    processMessageLink: (link) => {
      if(link.startgroup !== undefined || link.startchannel !== undefined) {
        const requestedRights = backend.model.peer.parseBotAdminRights(link.admin);
        const scope = backend.model.peer.botAddToChatScope(link, requestedRights);
        return backend.usernames.resolve({username: link.domain}).then(async(peer) => {
          if(backend.model.peer.isBot(peer)) {
            await showAddBotToChat({
              botId: peer.id,
              scope,
              startParam: link.startgroup,
              requestedRights
            });
            return;
          }
          openPeerProfile(peer.id.toPeerId(!backend.model.peer.isUser(peer)));
        }, (err) => {
          processor.showUsernameResolveError(err);
        });
      }
      if(isBarePeerMessageLink(link)) {
        return openPeerProfileByUsername({
          username: link.domain,
          resolveUsername: (username) => backend.usernames.resolve({username}),
          onError: (err) => processor.showUsernameResolveError(err)
        });
      }
      const postId = link.post ? +link.post : undefined;
      const commentId = link.comment ? +link.comment : undefined;
      const threadId = link.thread ? +link.thread : undefined;
      return appImManager.openUsername({
        userName: link.domain,
        lastMsgId: postId,
        pollOption: link.option,
        commentId,
        startParam: link.start,
        stack: link.stack,
        threadId,
        mediaTimestamp: link.t && +link.t,
        text: link.text
      });
    },

    processPrivatePostLink: async(link) => {
      const chatId = link.channel.toChatId();
      const userId = link.channel.toUserId();
      const {chat, user} = await namedPromises({
        chat: backend.peers.get(chatId.toPeerId(true)),
        user: backend.peers.get(userId.toPeerId(false))
      });
      const isBotforum = backend.model.peer.isBotForumView(user);
      if(!chat && !isBotforum) {
        try {
          await backend.chats.resolveChannel(chatId);
        } catch(err) {
          toastNew({langPackKey: 'LinkNotFound'});
          throw err;
        }
      }
      const postId = +link.post;
      const threadId = link.thread ? +link.thread : undefined;
      return appImManager.op({
        peer: chat || user,
        lastMsgId: postId,
        threadId,
        pollOption: link.option,
        stack: link.stack,
        mediaTimestamp: link.t && +link.t
      });
    },

    processStickerSetLink: (link) => {
      return showStickersPopup(backend.model.input.stickerSetRef({kind: StickerSetRefKind.SHORT_NAME, shortName: link.set}), link.type === INTERNAL_LINK_TYPE.EMOJI_SET);
    },

    processJoinChatLink: (link) => {
      return backend.invites.check(link.invite).then(async(chatInvite) => {
        const inviteKind = backend.model.chatInvite.kind(chatInvite);
        if(inviteKind === ChatInviteKind.ALREADY || inviteKind === ChatInviteKind.PEEK) {
          appImManager.open({
            peerId: chatInvite.chat.id.toPeerId(true)
          });
          return;
        }
        if(backend.model.chatInvite.linkDetails(chatInvite).subscription && !backend.model.chatInvite.canRefulfillSubscription(chatInvite)) {
          const inputInvoice = backend.model.input.invoice({
            kind: InvoiceKind.CHAT_INVITE_SUBSCRIPTION,
            hash: link.invite
          });
          const popup = await PopupPayment.create({
            inputInvoice,
            chatInvite,
            noPaymentForm: true
          });
          popup.addEventListener('finish', (result) => {
            if(result === 'paid') {
              processor.processJoinChatLink(link);
            }
          });
          return popup;
        }
        return PopupElement.createPopup(PopupJoinChatInvite, link.invite, chatInvite);
      }, (err) => {
        if(backend.model.error.kind(err) === BackendErrorKind.LINK_UNAVAILABLE) {
          toastNew({langPackKey: 'InviteExpired'});
        }
      });
    },

    processVoiceChatLink: async(link) => {
      const openPeerId = (peerId) => {
        if(appImManager.chat.peerId !== peerId) {
          return appImManager.setInnerPeer({peerId});
        }
      };
      if(link.livestream !== undefined) {
        const peer = await backend.usernames.resolve({username: link.domain});
        const peerId = peer.id.toPeerId(true);
        await openPeerId(peerId);
        return appImManager.joinLiveStream(peerId);
      }
      if(!IS_GROUP_CALL_SUPPORTED) {
        return;
      }
      const target = backend.model.call.linkTarget(link);
      if(target) {
        await openPeerId(target.peerId);
        return appImManager.joinGroupCall(target.peerId, target.callId);
      }
    },

    processConferenceCallLink: (link) => {
      return appImManager.joinConference(backend.model.input.groupCallRef({
        kind: GroupCallRefKind.SLUG,
        slug: link.slug
      }));
    },

    processUserPhoneNumberLink: (link) => {
      return backend.contacts.resolvePhone(link.phone).then((user) => {
        const peerId = user.id.toPeerId(false);
        if(!link.text) {
          openPeerProfile(peerId);
          return;
        }
        return appImManager.setInnerPeer({
          peerId,
          text: link.text
        });
      }).catch((err) => {
        if(backend.model.error.kind(err) === BackendErrorKind.CONTACT_NOT_FOUND) {
          toastNew({langPackKey: 'Alert.UserDoesntExists'});
        }
      });
    },

    processInvoiceLink: (link) => {
      if(!backend.supports('payments.checkout')) {
        return;
      }
      const inputInvoice = backend.model.input.invoice({kind: InvoiceKind.SLUG, slug: link.slug});
      return backend.payments.getPaymentForm(inputInvoice).then((paymentForm) => {
        return PopupPayment.create({inputInvoice, paymentForm});
      }, (err) => {
        if(backend.model.error.kind(err) === BackendErrorKind.INVALID_INVOICE) {
          toastNew({langPackKey: 'PaymentInvoiceLinkInvalid'});
        }
        throw err;
      });
    },

    processAttachMenuBotLink: async(link) => {
      const botUsername = link.attach || link.domain || link.nestedLink.domain;
      const resolvedAttachPeer = await backend.usernames.resolve({username: botUsername}).catch(() => undefined);
      const user = backend.model.peer.isUser(resolvedAttachPeer) ? resolvedAttachPeer : undefined;
      let processInternalLinkResult;
      if(link.attach !== undefined) {
        processInternalLinkResult = processor.processInternalLink(link.nestedLink);
      }
      let errorLangPackKey;
      if(!user) {
        errorLangPackKey = 'Alert.UserDoesntExists';
      } else if(!backend.model.peer.isBotAttachMenu(user)) {
        errorLangPackKey = 'BotCantAddToAttachMenu';
      }
      if(errorLangPackKey) {
        toastNew({langPackKey: errorLangPackKey});
        return;
      }
      processInternalLinkResult && (await processInternalLinkResult);
      const attachMenuBot = await appImManager.toggleBotInAttachMenu(user.id, true);
      if(link.choose) {
        const choose = link.choose.split('+');
        const filteredTypes = choose.filter((type) => backend.model.peer.supportsAttachMenuPeerType(attachMenuBot, type));
        const chosenPeerId = await showPickUser3Popup(filteredTypes);
        await appImManager.setInnerPeer({peerId: chosenPeerId});
      }
      appImManager.chat.openWebApp({attachMenuBot, startParam: link.startattach});
    },

    processWebAppLink: async(link) => {
      const resolvedWebAppPeer = await backend.usernames.resolve({username: link.domain}).catch(() => undefined);
      const user = backend.model.peer.isUser(resolvedWebAppPeer) ? resolvedWebAppPeer : undefined;
      if(!user) {
        toastNew({langPackKey: 'Alert.UserDoesntExists'});
        return;
      }
      const botId = user.id;
      const commonOptions = {
        compact: link.mode === 'compact',
        fullscreen: link.mode === 'fullscreen',
        startParam: link.startapp,
        botId
      };
      if(!link.appname) {
        if(!backend.model.peer.isBotHasMainApp(user)) {
          toastNew({langPackKey: 'Alert.BotAppDoesntExist'});
          return;
        }
        if(link.masked) {
          await appImManager.confirmBotWebViewInner({
            botId
          });
        }
        appImManager.chat.openWebApp(Object.assign({}, commonOptions, {main: true}));
        return;
      }
      let messagesBotApp;
      try {
        messagesBotApp = await backend.bots.getBotApp(botId, link.appname);
      } catch(err) {
        if(backend.model.error.kind(err) === BackendErrorKind.APP_UNAVAILABLE) {
          toastNew({langPackKey: 'Alert.BotAppDoesntExist'});
          return;
        }
        throw err;
      }
      const isBotAttachMenu = backend.model.peer.isBotAttachMenu(user);
      const isBotAppInactive = backend.model.peer.isAttachMenuBotInactive(messagesBotApp);
      const attachMenuBot = isBotAttachMenu && (await appImManager.toggleBotInAttachMenu(botId, true));
      let haveWriteAccess;
      if(!attachMenuBot && (link.masked || isBotAppInactive)) {
        haveWriteAccess = await appImManager.confirmBotWebViewInner({
          botId,
          requestWriteAccess: backend.model.message.isUrlAuthRequestWriteAccess(messagesBotApp),
          showDisclaimer: isBotAttachMenu && isBotAppInactive
        });
      }
      appImManager.chat.openWebApp(Object.assign({}, commonOptions, {
        attachMenuBot,
        writeAllowed: haveWriteAccess,
        app: messagesBotApp.app,
        noConfirmation: !attachMenuBot,
        hasSettings: backend.model.peer.hasAttachMenuSettings(messagesBotApp)
      }));
    },

    processListLink: async(link) => {
      let chatlistInvite;
      try {
        chatlistInvite = await backend.folders.checkInvite(link.slug);
      } catch(err) {
        if(backend.model.error.kind(err) === BackendErrorKind.LINK_UNAVAILABLE) {
          toastNew({langPackKey: 'SharedFolder.Link.Expired'});
          return;
        }
        throw err;
      }
      PopupElement.createPopup(PopupSharedFolderInvite, {
        chatlistInvite,
        slug: link.slug
      });
    },

    processStoryLink: async(link) => {
      const event = window.event;
      const bubble = findUpClassName(event.target, 'bubble');
      if(bubble && bubble.classList.contains('story')) {
        simulateClickEvent(bubble.querySelector('.media-container').querySelector('img, video'));
        return;
      }
      let peer;
      try {
        peer = await backend.usernames.resolve({username: link.domain});
      } catch(err) {
        if(backend.model.error.kind(err) === BackendErrorKind.HANDLE_NOT_FOUND) {
          toastNew({langPackKey: 'NoUsernameFound'});
        } else {
          console.error(err);
        }
        return;
      }
      const peerId = peer.id.toPeerId(!backend.model.peer.isUser(peer));
      const [storyItem] = await backend.stories.getByIds({peerId, storyIds: [+link.story]});
      if(!storyItem) {
        toastNew({langPackKey: 'NoStoryFound'});
        return;
      }
      createStoriesViewerWithPeer({
        peerId,
        id: +link.story
      });
    },

    processBoostLink: async(link) => {
      let peerId = link.channel ? link.channel.toPeerId(true) : undefined;
      if(peerId === undefined) {
        const chat = await backend.usernames.resolve({username: link.domain});
        peerId = chat.id.toPeerId(true);
      }
      PopupElement.createPopup(PopupBoost, peerId);
    },

    processPremiumFeaturesLink: async() => {
      if(backend.session.peekPremium()) {
        toastNew({langPackKey: 'Premium.Offset.AlreadyHave'});
        return;
      }
      PopupPremium.show();
    },

    processGiftCodeLink: (link) => {
      PopupElement.createPopup(PopupGiftLink, link.slug, link.stack);
    },

    processBusinessChatLink: async(link) => {
      const resolved = await backend.business.resolveBusinessChatLink(link.slug);
      appImManager.setInnerPeer({
        peerId: resolved.peerId,
        text: resolved.message,
        entities: resolved.entities
      });
    },

    processStarsTopupLink: async(link) => {
      const middlewareHelper = getMiddleware();
      const balance = +(await prefetchStars(middlewareHelper.get()));
      middlewareHelper.destroy();
      const purpose = link.purpose || 'topup';
      const itemPrice = +link.balance;
      if(balance >= itemPrice) {
        toastNew({
          langPackKey: 'Stars.TopUp.Enough',
          langPackArguments: [
            anchorCallback(() => {
              hideToast();
              const popup = PopupElement.createPopup(PopupStars, {
                onTopup: () => {
                  popup.hide();
                },
                purpose
              });
            })
          ]
        });
        return;
      }
      const popup = PopupElement.createPopup(PopupStars, {
        itemPrice,
        onTopup: () => {
          popup.hide();
        },
        purpose
      });
    },

    processShareLink: async(link) => {
      const {peerId, threadId, monoforumThreadId} = await showSharingPicker2Popup();
      appImManager.setInnerPeer({
        peerId,
        threadId,
        monoforumThreadId,
        text: [link.url, link.text].filter(Boolean).join('\n')
      });
    },

    processUniqueStarGiftLink: async(link) => {
      const gift = await backend.payments.getGiftBySlug(link.slug).catch(noop);
      if(!gift) {
        toastNew({langPackKey: 'Error.AnError'});
        return;
      }
      PopupStarGiftInfo.open(gift);
    },

    processStarGiftCollectionLink: async(link) => {
      const peer = await backend.usernames.resolve({username: link.domain});
      const peerId = peer.id.toPeerId(!backend.model.peer.isUser(peer));
      if(appImManager.chat.peerId !== peerId) {
        await appImManager.setInnerPeer({peerId});
        await pause(500);
      }
      appSidebarRight.toggleSidebar(true, true);
      appSidebarRight.sharedMediaTab.setSearchTab('gifts');
      appSidebarRight.sharedMediaTab.searchSuper.stargiftsActions?.setFilters({chosenCollection: Number(link.id)});
    },

    processStoryAlbumLink: async(link) => {
      const peer = await backend.usernames.resolve({username: link.domain});
      const peerId = peer.id.toPeerId(!backend.model.peer.isUser(peer));
      const albumId = +link.id;
      if(peerId === backend.session.peekMyId()) {
        const existing = appSidebarRight.getTab(AppMyStoriesTab);
        if(existing) {
          existing.setAlbum(albumId);
          return;
        }
        await appSidebarRight.createTab(AppMyStoriesTab).open(Object.assign({}, AppMyStoriesTab.getInitArgs(), {initialAlbumId: albumId}));
        appSidebarRight.toggleSidebar(true, true);
      } else {
        if(appImManager.chat.peerId !== peerId) {
          await appImManager.setInnerPeer({peerId});
          await pause(500);
        }
        appSidebarRight.toggleSidebar(true, true);
        appSidebarRight.sharedMediaTab.setSearchTab('stories');
        appSidebarRight.sharedMediaTab.searchSuper.storiesSetAlbum(albumId);
      }
    },

    processInstantViewLink: async(link) => {
      const {openInstantViewInAppBrowser} = await import('@components/browser');
      openInstantViewInAppBrowser({
        url: link.url
      });
    }
  };
}
