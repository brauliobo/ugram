import {copyTextToClipboard} from '@helpers/clipboard';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import {getAppSidebarRight} from '@components/sidebarRight/getAppSidebarRight';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import PeerProfileModal from './PeerProfileModal.vue';
import {mountOverlayEditModal} from './editModalOverlay';
import {createPeerProfileController} from './peerProfileController';

export async function openSharedMediaInSidebar({sidebar, peerId, threadId, mediaTab, mediaFilter} = {}) {
  const targetSidebar = sidebar || getAppSidebarRight();
  if(!targetSidebar) return;

  const existingTab = targetSidebar.sharedMediaTab;
  let tab;
  if(existingTab && existingTab.peerId === peerId && existingTab.threadId === threadId) {
    tab = existingTab;
    const cleanup = await tab.fillProfileElements?.();
    cleanup?.();
    await tab.loadSidebarMedia?.(true);
    const history = targetSidebar.historyTabIds;
    if(Array.isArray(history) && history.includes(tab)) {
      if(history[history.length - 1] !== tab) {
        await targetSidebar.closeTabsUntilTab?.(tab);
      }
    } else {
      await tab.open?.();
    }
  } else {
    tab = targetSidebar.createSharedMediaTab?.();
    if(!tab) return;
    if(tab.container && !tab.container.parentElement && targetSidebar.tabsContainer) {
      targetSidebar.tabsContainer.append(tab.container);
    }
    const hasOtherActiveTab = Boolean(existingTab && existingTab !== tab);
    tab.isFirst = !hasOtherActiveTab;
    tab.destroyable = hasOtherActiveTab;
    tab.setPeer(peerId, threadId);
    const cleanup = await tab.fillProfileElements?.();
    cleanup?.();
    await tab.loadSidebarMedia?.(true);
    await tab.open?.();
  }

  targetSidebar.toggleSidebar?.(true);

  if(mediaTab) {
    const searchSuper = tab.searchSuper;
    if(searchSuper) {
      const idx = searchSuper.mediaTabs?.findIndex((entry) => entry.type === mediaTab) ?? -1;
      if(idx !== -1) {
        searchSuper.toggleContainerHidden?.(false);
        searchSuper.mediaTabs[idx]?.menuTab?.classList?.remove('hide');
        searchSuper.selectTab(idx);
      } else {
        tab.setSearchTab?.(mediaTab);
      }
      if(mediaTab === 'media' && mediaFilter) {
        searchSuper.onMediaFilterChange?.(mediaFilter);
        void searchSuper.setMediaInputFilter?.(mediaFilter)?.then?.((restoredInputFilter) => {
          if(restoredInputFilter) {
            searchSuper.onMediaFilterChange?.(restoredInputFilter);
          }
        });
      }
      searchSuper.scrollToStart?.();
    } else {
      tab.setSearchTab?.(mediaTab);
    }
  }
}

function readSeedSharedMediaCounters(sidebar, peerId, threadId) {
  const tab = sidebar?.sharedMediaTab;
  if(!tab || tab.peerId !== peerId || tab.threadId !== threadId || !tab.searchSuper) {
    return undefined;
  }
  return {
    photos: tab.searchSuper.mediaCounters?.photos || 0,
    videos: tab.searchSuper.mediaCounters?.videos || 0,
    gifs: tab.searchSuper.mediaCounters?.gifs || 0,
    files: tab.searchSuper.counters?.files || 0,
    music: tab.searchSuper.counters?.music || 0,
    links: tab.searchSuper.counters?.links || 0,
    voice: tab.searchSuper.counters?.voice || 0
  };
}

export function createPeerProfileModalActions({
  peerId,
  threadId,
  close = () => {},
  sidebar,
  managers = rootScope.managers,
  deps = {}
} = {}) {
  const getSidebar = () => sidebar || getAppSidebarRight();
  const getAppImManager = deps.getAppImManager || (() => import('@lib/appImManager').then((m) => m.default));
  const openEditPeer = deps.openEditPeerModal || ((opts) => import('./editPeerModalMount').then((m) => m.openEditPeerModal(opts)));
  const openEditContact = deps.openEditContactModal || ((opts) => import('./editContactModalMount').then((m) => m.openEditContactModal(opts)));
  const openAvatarViewer = deps.openAvatarPhotoViewer || ((opts) => import('@components/mediaViewer/profileDetailViewerMount').then((m) => m.openAvatarPhotoViewer(opts)));
  const openGiftViewer = deps.openPinnedGiftViewer || ((opts) => import('@components/mediaViewer/profileDetailViewerMount').then((m) => m.openPinnedGiftViewer(opts)));
  const getChatManagementTabs = deps.getChatManagementTabs || (() => import('@components/solidJsTabs/tabs/chatManagementTabs'));
  const getSolidTabs = deps.getSolidTabs || (() => import('@components/solidJsTabs/tabs'));
  const runAddChatUsers = deps.addChatUsers || ((opts) => import('@components/addChatUsers').then((m) => m.default(opts)));
  const openDeleteDialog = deps.openDeleteDialog || (async(targetPeerId) => {
    const [{default: PopupElement}, {default: PopupDeleteDialog}] = await Promise.all([
      import('@components/popups'),
      import('@components/popups/deleteDialog')
    ]);
    return PopupElement.createPopup(PopupDeleteDialog, targetPeerId);
  });
  const openBirthdayPopup = deps.showBirthdayPopup || ((opts) => import('@components/popups/birthday').then((m) => m.default(opts)));
  const openStarsRatingPopup = deps.showStarsRatingPopup || ((opts) => import('@components/popups/starsRating').then((m) => m.default(opts)));
  const openPeerReport = deps.showPeerReport || ((targetPeerId) => import('@components/popups/reportAd').then((m) => m.showPeerReport(targetPeerId)));
  const openShareContact = deps.showShareContactPicker || ((opts) => import('./shareContact').then((m) => m.default(opts)));
  const openQrCodePopup = deps.showMyQrCodePopup || ((targetPeerId) => import('@components/popups/myQrCode').then((m) => m.default(targetPeerId)));
  const openSharedMedia = deps.openSharedMediaInSidebar || openSharedMediaInSidebar;

  const closeImmediate = () => close({immediate: true});

  const openEditUser = () => {
    closeImmediate();
    return openEditContact({peerId});
  };

  const openMediaSection = (mediaTab, mediaFilter) => {
    closeImmediate();
    return openSharedMedia({
      sidebar: getSidebar(),
      peerId,
      threadId,
      mediaTab,
      mediaFilter
    });
  };

  return {
    addContact: openEditUser,
    addMembers: async() => {
      closeImmediate();
      const targetSidebar = getSidebar();
      if(!targetSidebar) return;
      await runAddChatUsers({peerId, slider: targetSidebar});
      targetSidebar.toggleSidebar?.(true);
    },
    birthday: () => {
      closeImmediate();
      return openBirthdayPopup({suggestForPeer: peerId});
    },
    call: async() => {
      closeImmediate();
      const appImManager = await getAppImManager();
      return appImManager.callUser(peerId.toUserId(), 'voice');
    },
    copy: (value) => {
      if(!value) return;
      copyTextToClipboard(value);
      toastNew({langPackKey: 'TextCopied'});
    },
    edit: openEditUser,
    leaveChat: () => {
      if(!peerId?.isAnyChat?.()) return;
      closeImmediate();
      return openDeleteDialog(peerId);
    },
    location: (address) => {
      if(!address) return;
      copyTextToClipboard(address);
      toastNew({langPackKey: 'TextCopied'});
    },
    manage: async() => {
      closeImmediate();
      const targetSidebar = getSidebar();
      if(threadId && (await managers?.appPeersManager?.isForum?.(peerId))) {
        const {AppEditTopicTab} = await getSolidTabs();
        await targetSidebar?.createTab?.(AppEditTopicTab)?.open?.({peerId, threadId});
        targetSidebar?.toggleSidebar?.(true);
        return;
      }
      if(peerId?.isAnyChat?.()) {
        return openEditPeer({chatId: peerId.toChatId(), slider: targetSidebar});
      }
      if(await managers?.appUsersManager?.isBot?.(peerId)) {
        const {AppEditBotTab} = await getSolidTabs();
        await targetSidebar?.createTab?.(AppEditBotTab)?.open?.(peerId);
        targetSidebar?.toggleSidebar?.(true);
        return;
      }
      return openEditContact({peerId});
    },
    message: async() => {
      close();
      const appImManager = await getAppImManager();
      return appImManager.setInnerPeer({peerId});
    },
    openAdmins: async() => {
      if(!peerId?.isAnyChat?.()) return;
      closeImmediate();
      const targetSidebar = getSidebar();
      if(!targetSidebar) return;
      const {AppChatAdministratorsTab} = await getChatManagementTabs();
      await targetSidebar.createTab(AppChatAdministratorsTab).open({chatId: peerId.toChatId()});
      targetSidebar.toggleSidebar?.(true);
    },
    openAvatar: () => openAvatarViewer({peerId}),
    openBotApp: async() => {
      close();
      const appImManager = await getAppImManager();
      return appImManager.setInnerPeer({peerId});
    },
    openBotPrivacy: (botInfo) => {
      const url = botInfo?.privacy_policy_url;
      if(url) {
        safeWindowOpen(url);
      }
    },
    openCommunity: async(community) => {
      if(!community?.peerId) return;
      closeImmediate();
      const appImManager = await getAppImManager();
      return appImManager.setInnerPeer({peerId: community.peerId});
    },
    openDiscussion: async(_value, profile) => {
      const linkedChatId = profile?.fullPeer?.linked_chat_id;
      if(!linkedChatId) return;
      closeImmediate();
      const targetPeerId = linkedChatId.toPeerId ? linkedChatId.toPeerId(true) : -Math.abs(Number(linkedChatId));
      const appImManager = await getAppImManager();
      return appImManager.setInnerPeer({peerId: targetPeerId});
    },
    openGift: (gift) => openGiftViewer({gift, peerId}),
    openGroups: () => openMediaSection('groups'),
    openMembers: async() => {
      if(!peerId?.isAnyChat?.()) return;
      closeImmediate();
      const targetSidebar = getSidebar();
      if(!targetSidebar) return;
      const {AppChatMembersTab} = await getChatManagementTabs();
      await targetSidebar.createTab(AppChatMembersTab).open(peerId.toChatId());
      targetSidebar.toggleSidebar?.(true);
    },
    openPersonalChannel: async(channel) => {
      if(!channel?.peerId) return;
      closeImmediate();
      const appImManager = await getAppImManager();
      return appImManager.setInnerPeer({peerId: channel.peerId});
    },
    openPosts: () => openMediaSection('stories'),
    openRecommendedBot: async(recommendedBotPeerId) => {
      if(!recommendedBotPeerId) return;
      closeImmediate();
      const appImManager = await getAppImManager();
      return appImManager.setInnerPeer({peerId: recommendedBotPeerId});
    },
    openSavedMusic: () => openMediaSection('music'),
    openSharedMedia: (item) => {
      if(!item?.mediaTab) return;
      return openMediaSection(item.mediaTab, item.mediaFilter);
    },
    openStories: () => openMediaSection('stories'),
    openStory: () => openMediaSection('stories'),
    qr: () => {
      closeImmediate();
      return openQrCodePopup(peerId);
    },
    rating: (_value, profile) => {
      if(!profile?.fullPeer?.stars_rating) return;
      closeImmediate();
      return openStarsRatingPopup({user: profile.peer, userFull: profile.fullPeer});
    },
    report: () => {
      closeImmediate();
      return openPeerReport(peerId);
    },
    share: async() => {
      closeImmediate();
      const appImManager = await getAppImManager();
      return openShareContact({
        appImManager,
        contactPeerId: peerId,
        managers
      });
    }
  };
}

export function openPeerProfileModal({
  peerId,
  threadId,
  sidebar,
  managers = rootScope.managers,
  actions,
  avatarControllerFactory,
  canEdit,
  onEdit,
  sourceAvatarEl,
  dependencies,
  deps
} = {}) {
  const targetSidebar = sidebar || getAppSidebarRight();
  return mountOverlayEditModal({
    component: PeerProfileModal,
    owner: 'peer-profile-modal',
    route: peerId ? {resource: 'profiles', id: String(peerId)} : undefined,
    sourceAvatarEl,
    targetAvatarSelector: '.profile-avatar-button',
    createProps: ({close, middleware}) => {
      const modalActions = createPeerProfileModalActions({
        peerId,
        threadId,
        close,
        sidebar: targetSidebar,
        managers,
        deps
      });
      const controller = createPeerProfileController({
        actions: {...modalActions, ...(actions || {})},
        initialSharedMediaCounters: readSeedSharedMediaCounters(targetSidebar, peerId, threadId),
        peerId,
        threadId
      }, {
        managers,
        ...(dependencies || {})
      });
      return {
        avatarControllerFactory,
        canEdit,
        controller,
        middleware,
        onEdit,
        onClose: () => {
          controller.dispose();
          close();
        }
      };
    }
  });
}
