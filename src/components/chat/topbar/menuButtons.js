import mediaSizes from '@helpers/mediaSizes';
import rootScope from '@lib/rootScope';
import PopupDeleteDialog from '@components/popups/deleteDialog';
import {showPeerReport} from '@components/popups/reportAd';
import PeerTitle from '@components/peerTitle';
import {toastNew} from '@components/toast';
import showShareContactPicker from '@components/profile/shareContact';
import apiManagerProxy from '@lib/apiManagerProxy';
import PopupElement from '@components/popups';
import confirmationPopup from '@components/confirmationPopup';
import clearHistoryWithConfirmation from '@components/clearHistory';
import AppStatisticsTab from '@components/sidebarRight/tabs/statistics';
import {ChatType} from '@components/chat/chatType';
import PopupSendGift from '@components/popups/sendGift';
import appDialogsManager from '@lib/appDialogsManager';
import {wrapAsyncClickHandler} from '@helpers/wrapAsyncClickHandler';
import createSubmenuTrigger from '@components/createSubmenuTrigger';
import PopupPremium from '@components/popups/premium';
import showNoForwardsPopup from '@components/popups/noForwards';
import showAddBotToChat from '@components/popups/addBotToChat';
import openBoosts from '@components/openBoosts';
import getAddBotToChatAction from '@appManagers/utils/bots/getAddBotToChatAction';
import {appSettingsContract} from '@components/chat/topbar/shared';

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

  const onBoostClick = () => openBoosts({peerId: topbar.peerId, slider: topbar.appSidebarRight});
  const getBotAddToChatAction = () => topbar.peerId.isUser() && getAddBotToChatAction(topbar.chat.peer, topbar.chat.fullPeer());
  const onAddBotToChat = () => showAddBotToChat({botId: topbar.peerId.toUserId()});
  const verifyAddBotToChat = (text) => () => getBotAddToChatAction()?.text === text;
  const canToggleMute = () => topbar.chat.type === ChatType.Chat && !topbar.chat.monoforumThreadId && rootScope.myId !== topbar.peerId;
  const isLocalMuted = () => topbar.managers.appNotificationsManager.isPeerLocalMuted({
    peerId: topbar.peerId,
    respectType: false,
    threadId: topbar.chat.threadId
  });
  const getSharingUserFull = () => {
    if(!topbar.peerId.isUser() || topbar.peerId === rootScope.myId || topbar.chat.isBot) {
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
      Promise.resolve(topbar.managers.appProfileManager.getChannelFull(topbar.peerId.toChatId())).then((channelFull) => {
        if(middleware() && channelFull.linked_chat_id) {
          topbar.chat.appImManager.setInnerPeer({
            peerId: channelFull.linked_chat_id.toPeerId(true)
          });
        }
      });
    },
    verify: async() => {
      const chatFull = await topbar.managers.appProfileManager.getCachedFullChat(topbar.peerId.toChatId());
      return topbar.chat.type === ChatType.Chat && !!chatFull?.linked_chat_id;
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
      if(!apiManagerProxy.isForum(topbar.peerId)) {
        return false;
      }
      const dialog = await topbar.managers.appMessagesManager.getDialogOnly(topbar.peerId);
      return !!(dialog && dialog.pFlags.view_forum_as_messages);
    }
  }, {
    icon: 'topics',
    text: 'SavedViewAsChats',
    onClick: () => {
      topbar.chat.appImManager.toggleViewAsMessages(topbar.peerId, false);
    },
    verify: () => topbar.peerId === rootScope.myId && !topbar.chat.threadId && !topbar.chat.appSettings.savedAsForum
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
    verify: async() => !topbar.chat.isBot && (topbar.chat.monoforumThreadId || topbar.peerId).isUser() && !(await topbar.managers.appPeersManager.isContact(topbar.chat.monoforumThreadId || topbar.peerId))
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
        managers: topbar.managers,
        appImManager: topbar.chat.appImManager
      });
    },
    verify: async() => rootScope.myId !== topbar.peerId && topbar.peerId.isUser() && (await topbar.managers.appPeersManager.isContact(topbar.peerId)) && !!(await topbar.managers.appUsersManager.getUser(topbar.peerId.toUserId())).phone
  }, {
    icon: 'gift',
    text: 'Chat.Menu.SendGift',
    onClick: () => PopupElement.createPopup(PopupSendGift, {peerId: topbar.peerId}),
    verify: async() => {
      return (topbar.chat.isChannel || (topbar.chat.peerId.isUser() && !topbar.chat.isBot && (await topbar.managers.appUsersManager.isRegularUser(topbar.peerId)))) && !(topbar.chat.type === ChatType.Logs);
    }
  }, {
    icon: 'message',
    text: 'ChannelDirectMessages.Manage',
    onClick: () => topbar.onDirectMessagesClick(),
    verify: () => topbar.chat.isChannel && topbar.chat.canManageDirectMessages && !topbar.chat.isMonoforum && !!topbar.chat.peer.linked_monoforum_id && topbar.chat.type !== ChatType.Logs
  }, {
    icon: 'statistics',
    text: 'Statistics',
    onClick: () => {
      topbar.appSidebarRight.createTab(AppStatisticsTab).open(topbar.peerId.toChatId());
      topbar.appSidebarRight.toggleSidebar(true);
    },
    verify: () => !topbar.chat.monoforumThreadId && topbar.managers.appProfileManager.canViewStatistics(topbar.peerId)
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
      topbar.managers.appMessagesManager.sendText({peerId: topbar.peerId, text: '/settings'});
    },
    verify: async() => {
      try {
        const attachMenuBot = await topbar.managers.appAttachMenuBotsManager.getAttachMenuBot(topbar.peerId.toUserId());
        return !!attachMenuBot?.pFlags?.has_settings;
      } catch(err) {
        void err;
        return false;
      }
    }
  }, {
    icon: 'premium_translate',
    text: 'Translate',
    onClick: () => {
      topbar.managers.appTranslationsManager.togglePeerTranslations(topbar.peerId, false).then(() => {
        if(topbar.chat.peerTranslation.canTranslate()) {
          topbar.chat.peerTranslation.toggle(true);
        }
      });
    },
    verify: async() => {
      if(!topbar.chat.peerTranslation.areTranslationsAvailable()) {
        return false;
      }
      const fullPeer = await topbar.managers.appProfileManager.getCachedProfileByPeerId(topbar.peerId);
      return fullPeer && 'pFlags' in fullPeer && !!fullPeer.pFlags.translations_disabled;
    }
  }, {
    icon: 'lock',
    text: 'BlockUser',
    onClick: () => {
      topbar.blockUser();
    },
    verify: async() => {
      if(!topbar.peerId.isUser()) {
        return false;
      }
      const userFull = await topbar.managers.appProfileManager.getCachedFullUser(topbar.peerId.toUserId());
      return topbar.peerId !== rootScope.myId && userFull && !userFull.pFlags?.blocked;
    }
  }, {
    icon: 'lockoff',
    text: 'Unblock',
    onClick: () => {
      topbar.managers.appUsersManager.toggleBlock(topbar.peerId, false).then(() => {
        toastNew({langPackKey: 'UserUnblocked'});
      });
    },
    verify: async() => {
      const userFull = await topbar.managers.appProfileManager.getCachedFullUser(topbar.peerId.toUserId());
      return !!userFull?.pFlags?.blocked;
    }
  }, {
    icon: 'sharingoff',
    text: 'DisableSharing',
    onClick: () => {
      if(!rootScope.premium) {
        PopupPremium.show({feature: 'pm_noforwards'});
        return;
      }
      const cb = () => topbar.managers.appProfileManager.toggleNoForwards(topbar.peerId, true);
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
      return !!userFull && !userFull.pFlags.noforwards_my_enabled && !userFull.pFlags.noforwards_peer_enabled;
    }
  }, {
    icon: 'sharingon',
    text: 'EnableSharing',
    onClick: async() => {
      const userFull = topbar.chat.fullPeer();
      const {peerId} = topbar;
      if(userFull.pFlags.noforwards_peer_enabled) {
        await confirmationPopup({
          titleLangKey: 'EnableSharing',
          descriptionLangKey: 'EnableSharingCaption',
          descriptionLangArgs: [new PeerTitle({peerId}).element],
          button: {
            langKey: 'SendRequest'
          }
        });
      }
      topbar.managers.appProfileManager.toggleNoForwards(peerId, false);
    },
    verify: async() => {
      const userFull = getSharingUserFull();
      return !!(userFull?.pFlags?.noforwards_my_enabled || userFull?.pFlags?.noforwards_peer_enabled);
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
  }, {
    icon: 'download',
    regularText: 'Export Chat History',
    onClick: () => {
      void import('@components/popups/exportData').then(({showExportDataPopup}) => {
        showExportDataPopup({
          peerId: topbar.peerId,
          threadId: topbar.chat.threadId,
          scope: topbar.chat.threadId ? 'topic' : 'chat',
          managers: topbar.managers
        });
      });
    },
    verify: () => topbar.chat.type === ChatType.Chat && !topbar.chat.isMonoforum
  }, {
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
      clearHistoryWithConfirmation({peerId: topbar.peerId, managers: topbar.managers});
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
