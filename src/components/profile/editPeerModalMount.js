import PopupElement from '@components/popups';
import PopupDeleteDialog from '@components/popups/deleteDialog';
import EditPeerModal from '@components/profile/EditPeerModal.vue';
import {pickPeerPhoto} from '@components/profile/editPeerModalController';
import {mountOverlayEditModal} from '@components/profile/editModalOverlay';
import appSidebarRight from '@components/sidebarRight';
import {getChatInviteLinksInitArgs} from '@components/sidebarRight/tabs/chatInviteLinkShared';
import {
  AppChatAdministratorsTab,
  AppChatDiscussionTab,
  AppChatInviteLinksTab,
  AppChatMembersTab,
  AppChatReactionsTab,
  AppChatRequestsTab,
  AppChatTypeTab,
  AppDirectMessagesTab,
  AppGroupPermissionsTab,
  AppRemovedUsersTab
} from '@components/solidJsTabs/tabs/chatManagementTabs';
import {AppAdminRecentActionsTab} from '@components/vueTabs/chatTopbarNavigation';
import {openGroupStickersTab} from '@components/vueTabs/groupStickersNavigation';
import rootScope from '@lib/rootScope';

function createPeerNavigation(slider) {
  const getSidebar = () => slider || appSidebarRight;
  const ensureSidebarOpen = (target) => {
    target.toggleSidebar?.(true);
  };

  return {
    openChatType(chatId, chatFull) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppChatTypeTab).open({chatId, chatFull});
    },
    openDiscussion(chatId, linkedChatId) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppChatDiscussionTab).open({chatId, linkedChatId});
    },
    openDirectMessages(chat) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppDirectMessagesTab).open({chat});
    },
    openReactions(chatId) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppChatReactionsTab).open({chatId});
    },
    async openWelcomeMessage() {
      const {AppChatAutomationTab} = await import('@components/solidJsTabs/tabs/settingsLeafTabs');
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppChatAutomationTab).open({connectedBot: undefined});
    },
    openPermissions(chatId) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppGroupPermissionsTab).open({chatId});
    },
    openInviteLinks(chatId) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppChatInviteLinksTab).open({
        chatId,
        p: getChatInviteLinksInitArgs(chatId)
      });
    },
    openAdministrators(chatId) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppChatAdministratorsTab).open({chatId});
    },
    openMembers(chatId) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppChatMembersTab).open(chatId);
    },
    openRequests(chatId) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppChatRequestsTab).open(chatId);
    },
    openRemovedUsers(chatId) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppRemovedUsersTab).open({chatId});
    },
    openRecentActions(chatId, isBroadcast) {
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppAdminRecentActionsTab).open({
        channelId: chatId,
        isBroadcast
      });
    },
    async openStatistics(chatId) {
      const {default: AppStatisticsTab} = await import('@components/sidebarRight/tabs/statistics');
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppStatisticsTab).open(chatId);
    },
    async openBoosts(chatId) {
      const {default: AppBoostsTab} = await import('@components/sidebarRight/tabs/boosts');
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppBoostsTab).open(chatId.toPeerId(true));
    },
    async openAffiliates(chatId) {
      const {showStarsRevenuePopup} = await import('@components/popups/stars');
      const controller = await showStarsRevenuePopup({
        peerId: chatId.toPeerId(true),
        managers: rootScope.managers
      });
      controller?.loadTab?.('affiliates');
      return controller;
    },
    openStickers(chatId) {
      const target = getSidebar();
      openGroupStickersTab(target, chatId, false);
    },
    async openAddToCommunity(chatId) {
      const {AppAddGroupToCommunityTab} = await import('@components/solidJsTabs/tabs/communityTabs');
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppAddGroupToCommunityTab).open({peerId: chatId.toPeerId(true)});
    },
    async openEditCommunity(communityId) {
      const {AppEditCommunityTab} = await import('@components/solidJsTabs/tabs/communityTabs');
      const target = getSidebar();
      ensureSidebarOpen(target);
      return target.createTab(AppEditCommunityTab).open({communityId});
    }
  };
}

export function openEditPeerModal({chatId, slider, managers} = {}) {
  const resolvedManagers = managers || {
    appAccountManager: rootScope.managers.appAccountManager,
    appChatInvitesManager: rootScope.managers.appChatInvitesManager,
    appChatsManager: rootScope.managers.appChatsManager,
    appEmojiManager: rootScope.managers.appEmojiManager,
    appStickersManager: rootScope.managers.appStickersManager,
    appProfileManager: rootScope.managers.appProfileManager,
    appUsersManager: rootScope.managers.appUsersManager
  };

  return mountOverlayEditModal({
    component: EditPeerModal,
    owner: 'edit-peer-modal',
    route: chatId ? {resource: 'profiles', id: String(chatId.toPeerId ? chatId.toPeerId(true) : -Math.abs(Number(chatId))), action: 'edit'} : undefined,
    createProps: ({close, middleware}) => ({
      chatId,
      managers: resolvedManagers,
      middleware,
      navigation: createPeerNavigation(slider),
      pickPhoto: pickPeerPhoto,
      onDelete: ({chatId: deleteChatId, close: closeModal}) => {
        PopupElement.createPopup(PopupDeleteDialog, deleteChatId.toPeerId(true), undefined, (promise) => {
          promise.then(() => closeModal(), () => {});
        });
      },
      onClose: close
    })
  });
}
