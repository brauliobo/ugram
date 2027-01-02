import mediaSizes from '@helpers/mediaSizes';
import PopupDeleteDialog from '@components/popups/deleteDialog';
import {showPeerReport} from '@components/popups/reportAd';
import PeerTitle from '@components/peerTitle';
import {toastNew} from '@components/toast';
import showShareContactPicker from '@components/profile/shareContact';
import PopupElement from '@components/popups';
import confirmationPopup from '@components/confirmationPopup';
import clearHistoryWithConfirmation from '@components/clearHistory';
import {ChatType} from '@components/chat/chatType';
import PopupSendGift from '@components/popups/sendGift';
import appDialogsManager from '@lib/appDialogsManager';
import {wrapAsyncClickHandler} from '@helpers/wrapAsyncClickHandler';
import createSubmenuTrigger from '@components/createSubmenuTrigger';
import PopupPremium from '@components/popups/premium';
import showNoForwardsPopup from '@components/popups/noForwards';
import showAddBotToChat from '@components/popups/addBotToChat';
import openBoosts from '@components/openBoosts';
import {appSettingsContract} from '@components/chat/topbar/shared';
import backend from '@backend';

export function buildTopbarMenuButtons(topbar) {
  topbar.autoDeleteBtnMenuOptions = createSubmenuTrigger({
    options: {
      text: 'AutoDeleteMessagesShort',
      separatorDown: true,
      verify: topbar.chat.canManageAutoDelete
    },
    createSubmenu: topbar.createAutoDeleteSubmenu.bind(topbar),
    direction: 'left-start'
  });

  topbar.historyBtnMenuOptions = createSubmenuTrigger({
    options: {
      icon: 'recent',
      text: 'ChatHistory.Menu',
      verify: () => topbar.chat.type === ChatType.Chat && !topbar.chat.isMonoforum
    },
    createSubmenu: topbar.createHistorySubmenu.bind(topbar),
    direction: 'left-start'
  });

  const onBoostClick = () => openBoosts({peerId: topbar.peerId, slider: topbar.appSidebarRight});
  const getBotAddToChatAction = () => topbar.peerId.isUser() && backend.model.peer.addBotToChatAction(topbar.chat.peer, topbar.chat.fullPeer());
  const onAddBotToChat = () => showAddBotToChat({botId: topbar.peerId.toUserId()});
  const verifyAddBotToChat = (text) => () => getBotAddToChatAction()?.text === text;
  const canToggleMute = () => topbar.chat.type === ChatType.Chat && !topbar.chat.monoforumThreadId && backend.session.peekMyId() !== topbar.peerId;
  const isLocalMuted = () => backend.account.isPeerMuted({
    peerId: topbar.peerId,
    respectType: false,
    threadId: topbar.chat.threadId
  });
  const getSharingUserFull = () => {
    if(!topbar.peerId.isUser() || topbar.peerId === backend.session.peekMyId() || topbar.chat.isBot) {
      return undefined;
    }
    return topbar.chat.fullPeer();
  };

  return [topbar.autoDeleteBtnMenuOptions, {
    icon: 'search',
    text: 'Search',
    onClick: () => {
      topbar.chat.initSearch();
    },
    verify: () => mediaSizes.isMobile
  }, {
    icon: 'filter',
    text: 'FilterActions',
    onClick: () => {
      topbar.onFilterActionsClick();
    },
    verify: () => mediaSizes.isMobile && topbar.chat.type === ChatType.Logs
  }, {
    icon: 'colorize',
    text: 'ChangeChatTheme',
    verify: () => backend.supports('themes') && canToggleMute() && topbar.peerId.isUser() &&
      !topbar.chat.isBot && !backend.model.peer.specialKind(topbar.peerId) && !backend.model.peer.isDeleted(topbar.chat.peer),
    onClick: () => import('@components/appearance/open').then(({openAppearance}) =>
      openAppearance({peerId: topbar.peerId}))
  }, {
    icon: 'mute',
    text: 'ChatList.Context.Mute',
    onClick: topbar.onMuteClick,
    verify: async() => canToggleMute() && !(await isLocalMuted())
  }, {
    icon: 'unmute',
    text: 'ChatList.Context.Unmute',
    onClick: topbar.onUnmuteClick,
    verify: () => canToggleMute() && isLocalMuted()
  }, {
    icon: 'comments',
    text: 'ViewDiscussion',
    onClick: () => {
      const middleware = topbar.chat.bubbles.getMiddleware();
      Promise.resolve(backend.profile.getFull({peerId: topbar.peerId})).then((channelFull) => {
        const linkedPeerId = backend.model.peer.linkedDiscussionPeerId(channelFull);
        if(middleware() && linkedPeerId) {
          topbar.chat.appImManager.setInnerPeer({
            peerId: linkedPeerId
          });
        }
      });
    },
    verify: () => {
      const chatFull = backend.profile.peekFull(topbar.peerId);
      return topbar.chat.type === ChatType.Chat && !!backend.model.peer.linkedDiscussionPeerId(chatFull);
    }
  }, {
    icon: 'phone',
    text: 'Call',
    onClick: topbar.onCallClick.bind(topbar, 'voice'),
    verify: topbar.verifyCallButton.bind(topbar, 'voice')
  }, {
    icon: 'videocamera',
    text: 'VideoCall',
    onClick: topbar.onCallClick.bind(topbar, 'video'),
    verify: topbar.verifyCallButton.bind(topbar, 'video')
  }, {
    icon: 'videochat',
    text: 'PeerInfo.Action.LiveStream',
    onClick: topbar.onJoinGroupCallClick,
    verify: topbar.verifyVideoChatButton.bind(topbar, 'broadcast')
  }, {
    icon: 'videochat',
    text: 'PeerInfo.Action.VoiceChat',
    onClick: topbar.onJoinGroupCallClick,
    verify: topbar.verifyVideoChatButton.bind(topbar, 'group')
  }, {
    icon: 'topics',
    text: 'TopicViewAsTopics',
    onClick: () => {
      topbar.chat.appImManager.toggleViewAsMessages(topbar.peerId, false);
    },
    verify: async() => {
      if(!backend.model.peer.isForum(backend.peers.peek(topbar.peerId))) {
        return false;
      }
      const dialog = await backend.dialogs.get({peerId: topbar.peerId});
      return backend.model.dialog.isViewForumAsMessages(dialog);
    }
  }, {
    icon: 'topics',
    text: 'SavedViewAsChats',
    onClick: () => {
      topbar.chat.appImManager.toggleViewAsMessages(topbar.peerId, false);
    },
    verify: () => topbar.peerId === backend.session.peekMyId() && !topbar.chat.threadId && !topbar.chat.appSettings.savedAsForum
  }, {
    icon: 'message',
    text: 'ChannelDirectMessages.ViewChats',
    onClick: () => {
      appDialogsManager.toggleForumTabByPeerId(topbar.peerId, true);
    },
    verify: () => topbar.chat.isMonoforum && !topbar.chat.monoforumThreadId && topbar.chat.canManageDirectMessages && !mediaSizes.isLessThanFloatingLeftSidebar && !appDialogsManager.hasForumOpenFor(topbar.peerId)
  }, {
    icon: 'select',
    text: 'Chat.Menu.SelectMessages',
    onClick: () => {
      const selection = topbar.chat.selection;
      selection.toggleSelection(true, true);
      if(topbar.chat.appSettings.chatContextMenuHintWasShown) {
        return;
      }
      const original = selection.toggleByElement.bind(selection);
      selection.toggleByElement = async(bubble) => {
        topbar.chat.setAppSettings('chatContextMenuHintWasShown', true);
        toastNew({langPackKey: 'Chat.Menu.Hint'});
        selection.toggleByElement = original;
        selection.toggleByElement(bubble);
      };
    },
    verify: () => !topbar.chat.selection.isSelecting && !!topbar.chat.bubbles.getRenderedLength() && !(topbar.chat.type === ChatType.Logs)
  }, {
    icon: 'select',
    text: 'Chat.Menu.ClearSelection',
    onClick: () => {
      topbar.chat.selection.cancelSelection();
    },
    verify: () => topbar.chat.selection.isSelecting
  }, {
    icon: 'adduser',
    text: 'AddContact',
    onClick: () => {
      topbar.addContact();
    },
    verify: async() => {
      const targetPeerId = topbar.chat.monoforumThreadId || topbar.peerId;
      return !topbar.chat.isBot && targetPeerId.isUser() && !backend.model.peer.isContact(await backend.peers.get(targetPeerId));
    }
  }, {
    icon: 'adduser',
    text: 'AddToGroup',
    onClick: onAddBotToChat,
    verify: verifyAddBotToChat('AddToGroup')
  }, {
    icon: 'adduser',
    text: 'BotAddToGroupOrChannel',
    onClick: onAddBotToChat,
    verify: verifyAddBotToChat('BotAddToGroupOrChannel')
  }, {
    icon: 'adduser',
    text: 'AddToChannel',
    onClick: onAddBotToChat,
    verify: verifyAddBotToChat('AddToChannel')
  }, {
    icon: 'forward',
    text: 'ShareContact',
    onClick: () => {
      showShareContactPicker({
        contactPeerId: topbar.peerId,
        appImManager: topbar.chat.appImManager
      });
    },
    verify: async() => {
      if(backend.session.peekMyId() === topbar.peerId || !topbar.peerId.isUser()) {
        return false;
      }
      const user = await backend.peers.get(topbar.peerId);
      return backend.model.peer.isContact(user) && !!user?.phone;
    }
  }, {
    icon: 'gift',
    text: 'Chat.Menu.SendGift',
    onClick: () => PopupElement.createPopup(PopupSendGift, {peerId: topbar.peerId}),
    verify: async() => {
      return (topbar.chat.isChannel || (topbar.chat.peerId.isUser() && !topbar.chat.isBot && backend.model.peer.isRegularUser(await backend.peers.get(topbar.peerId)))) && !(topbar.chat.type === ChatType.Logs);
    }
  }, {
    icon: 'message',
    text: 'ChannelDirectMessages.Manage',
    onClick: () => topbar.onDirectMessagesClick(),
    verify: () => topbar.chat.isChannel && topbar.chat.canManageDirectMessages && !topbar.chat.isMonoforum && !!backend.model.peer.linkedMonoforumPeerId(topbar.chat.peer) && topbar.chat.type !== ChatType.Logs
  }, {
    icon: 'statistics',
    text: 'Statistics',
    onClick: async() => {
      const {default: AppStatisticsTab} = await import('@components/sidebarRight/tabs/statistics');
      topbar.appSidebarRight.createTab(AppStatisticsTab).open(topbar.peerId.toChatId());
      topbar.appSidebarRight.toggleSidebar(true);
    },
    verify: () => !topbar.chat.monoforumThreadId && !topbar.peerId.isUser() && backend.model.peer.canViewStats(backend.profile.peekFull(topbar.peerId))
  }, {
    icon: 'addboost',
    text: 'BoostChannel',
    onClick: onBoostClick,
    verify: async() => topbar.chat.isBroadcast
  }, {
    icon: 'addboost',
    text: 'BoostGroup',
    onClick: onBoostClick,
    verify: async() => topbar.chat.isMegagroup
  }, {
    icon: 'bots',
    text: 'Settings',
    onClick: () => {
      backend.messages.sendText({peerId: topbar.peerId, text: '/settings'});
    },
    verify: async() => {
      try {
        const attachMenuBot = await backend.bots.getAttachMenuBot(topbar.peerId.toUserId());
        return backend.model.peer.hasAttachMenuSettings(attachMenuBot);
      } catch(err) {
        void err;
        return false;
      }
    }
  }, {
    icon: 'premium_translate',
    text: 'Translate',
    onClick: () => {
      backend.translations.togglePeerTranslations(topbar.peerId, false).then(() => {
        if(topbar.chat.peerTranslation.canTranslate()) {
          topbar.chat.peerTranslation.toggle(true);
        }
      });
    },
    verify: () => {
      if(!topbar.chat.peerTranslation.areTranslationsAvailable()) {
        return false;
      }
      const fullPeer = backend.profile.peekFull(topbar.peerId);
      return backend.model.peer.isTranslationsDisabled(fullPeer);
    }
  }, {
    icon: 'lock',
    text: 'BlockUser',
    onClick: () => {
      topbar.blockUser();
    },
    verify: () => {
      if(!topbar.peerId.isUser()) {
        return false;
      }
      const userFull = backend.profile.peekFull(topbar.peerId);
      return topbar.peerId !== backend.session.peekMyId() && !!userFull && !backend.model.peer.isBlocked(userFull);
    }
  }, {
    icon: 'lockoff',
    text: 'Unblock',
    onClick: () => {
      backend.users.setBlocked({peerId: topbar.peerId, blocked: false}).then(() => {
        toastNew({langPackKey: 'UserUnblocked'});
      });
    },
    verify: () => {
      if(!topbar.peerId.isUser()) {
        return false;
      }
      const userFull = backend.profile.peekFull(topbar.peerId);
      return backend.model.peer.isBlocked(userFull);
    }
  }, {
    icon: 'sharingoff',
    text: 'DisableSharing',
    onClick: () => {
      if(!backend.session.peekPremium()) {
        PopupPremium.show({feature: 'pm_noforwards'});
        return;
      }
      const cb = () => backend.profile.setNoForwards({peerId: topbar.peerId, enabled: true});
      if(topbar.chat.appSettings.seenTooltips.noForwards) {
        cb();
      } else {
        showNoForwardsPopup(() => {
          appSettingsContract.set('seenTooltips', 'noForwards', true);
          cb();
        });
      }
    },
    verify: async() => {
      const userFull = getSharingUserFull();
      return !!userFull && !backend.model.peer.hasNoForwards(userFull);
    }
  }, {
    icon: 'sharingon',
    text: 'EnableSharing',
    onClick: async() => {
      const userFull = topbar.chat.fullPeer();
      const {peerId} = topbar;
      if(backend.model.peer.isNoForwardsPeerEnabled(userFull)) {
        await confirmationPopup({
          titleLangKey: 'EnableSharing',
          descriptionLangKey: 'EnableSharingCaption',
          descriptionLangArgs: [new PeerTitle({peerId}).element],
          button: {
            langKey: 'SendRequest'
          }
        });
      }
      backend.profile.setNoForwards({peerId, enabled: false});
    },
    verify: async() => {
      const userFull = getSharingUserFull();
      return backend.model.peer.hasNoForwards(userFull);
    }
  }, {
    icon: 'dollar_circle',
    text: 'PaidMessages.ChargeFee',
    onClick: () => topbar.onToggleFeeClick(true),
    verify: () => topbar.verifyToggleFee(true)
  }, {
    icon: 'dollar_circle_x',
    text: 'PaidMessages.RemoveFee',
    onClick: () => topbar.onToggleFeeClick(false),
    verify: () => topbar.verifyToggleFee(false)
  }, {
    icon: 'clipboard',
    text: 'CompactDiffView',
    onClick: wrapAsyncClickHandler(async() => {
      await topbar.chatTopbarNavigation.openAdminRecentActions();
    }),
    verify: () => topbar.chat.type === ChatType.Logs
  }, topbar.historyBtnMenuOptions, {
    icon: 'flag',
    text: 'ReportChat',
    onClick: () => {
      showPeerReport(topbar.peerId);
    },
    verify: topbar.verifyIfCanReportChat
  }, {
    icon: 'message_crossed',
    text: 'ClearHistory',
    onClick: () => {
      clearHistoryWithConfirmation({peerId: topbar.peerId});
    },
    verify: topbar.verifyIfCanClearHistory
  }, {
    icon: 'delete',
    danger: true,
    text: 'Delete',
    onClick: () => {
      PopupElement.createPopup(
        PopupDeleteDialog,
        topbar.chat.monoforumThreadId || topbar.peerId,
        undefined,
        undefined,
        topbar.chat.threadId,
        topbar.chat.monoforumThreadId ? topbar.peerId : undefined
      );
    },
    verify: topbar.verifyIfCanDeleteChat
  }];
}
