import {openSavedMusic} from '@components/sidebarRight/tabs/savedMusic';
import {copyTextToClipboard} from '@helpers/clipboard';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import {getAppSidebarRight, peekAppSidebarRight} from '@components/sidebarRight/getAppSidebarRight';
import {applyProfileElements} from '@components/sidebarRight/tabs/sharedMediaTab';
import {toastNew} from '@components/toast';
import PeerProfileModal from './PeerProfileModal.vue';
import {mountOverlayEditModal} from './editModalOverlay';
import {createPeerProfileController} from './peerProfileController';
import backend from '@backend';

async function openSharedMediaInSidebar({sidebar: targetSidebar, peerId, threadId, mediaTab, mediaFilter}) {
  const existingTab = targetSidebar.sharedMediaTab;
  let tab;
  if(existingTab && existingTab.peerId === peerId && existingTab.threadId === threadId) {
    tab = existingTab;
    await applyProfileElements(tab);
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
    await applyProfileElements(tab);
    await tab.loadSidebarMedia?.(true);
    await tab.open?.();
  }

  targetSidebar.toggleSidebar(true);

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

function createPeerProfileModalActions({peerId, threadId, close, sidebar}) {
  const getSidebar = () => sidebar || getAppSidebarRight();
  const getAppImManager = () => import('@lib/appImManager').then((m) => m.default);
  const openEditPeer = (opts) => import('./editPeerModalMount').then((m) => m.openEditPeerModal(opts));
  const openEditContact = (opts) => import('./editContactModalMount').then((m) => m.openEditContactModal(opts));
  const openAvatarViewer = (opts) => import('@components/mediaViewer/profileDetailViewerMount').then((m) => m.openAvatarPhotoViewer(opts));
  const openGiftViewer = (opts) => import('@components/mediaViewer/profileDetailViewerMount').then((m) => m.openPinnedGiftViewer(opts));
  const getChatManagementTabs = () => import('@components/solidJsTabs/tabs/chatManagementTabs');
  const getSolidTabs = () => import('@components/solidJsTabs/tabs');
  const runAddChatUsers = (opts) => import('@components/addChatUsers').then((m) => m.default(opts));
  const openDeleteDialog = async(targetPeerId) => {
    const [{default: PopupElement}, {default: PopupDeleteDialog}] = await Promise.all([
      import('@components/popups'),
      import('@components/popups/deleteDialog')
    ]);
    return PopupElement.createPopup(PopupDeleteDialog, targetPeerId);
  };
  const openBirthdayPopup = (opts) => import('@components/popups/birthday').then((m) => m.default(opts));
  const openStarsRatingPopup = (opts) => import('@components/popups/starsRating').then((m) => m.default(opts));
  const openShareContact = (opts) => import('./shareContact').then((m) => m.default(opts));
  const openQrCodePopup = (targetPeerId) => import('@components/popups/myQrCode').then((m) => m.default(targetPeerId));

  const closeImmediate = () => close({immediate: true});

  const openEditUser = () => {
    closeImmediate();
    return openEditContact({peerId});
  };

  const openMediaSection = async(mediaTab, mediaFilter) => {
    closeImmediate();
    return openSharedMediaInSidebar({
      sidebar: await getSidebar(),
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
      const targetSidebar = await getSidebar();
      await runAddChatUsers({peerId, slider: targetSidebar});
      targetSidebar.toggleSidebar(true);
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
      const targetSidebar = await getSidebar();
      if(threadId && backend.model.peer.isForum(await backend.peers.get(peerId))) {
        const {AppEditTopicTab} = await getSolidTabs();
        await targetSidebar.createTab(AppEditTopicTab).open({peerId, threadId});
        targetSidebar.toggleSidebar(true);
        return;
      }
      if(peerId?.isAnyChat?.()) {
        return openEditPeer({chatId: peerId.toChatId(), slider: targetSidebar});
      }
      if(backend.model.peer.isBot(await backend.peers.get(peerId))) {
        const {AppEditBotTab} = await getSolidTabs();
        await targetSidebar.createTab(AppEditBotTab).open(peerId);
        targetSidebar.toggleSidebar(true);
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
      const targetSidebar = await getSidebar();
      const {AppChatAdministratorsTab} = await getChatManagementTabs();
      await targetSidebar.createTab(AppChatAdministratorsTab).open({chatId: peerId.toChatId()});
      targetSidebar.toggleSidebar(true);
    },
    openAvatar: () => openAvatarViewer({peerId}),
    openBotApp: async() => {
      close();
      const appImManager = await getAppImManager();
      return appImManager.setInnerPeer({peerId});
    },
    openBotPrivacy: (botInfo) => {
      const url = backend.model.peer.botProfile(botInfo)?.privacyPolicyUrl;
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
      const targetPeerId = backend.model.peer.linkedDiscussionPeerId(profile?.fullPeer);
      if(!targetPeerId) return;
      closeImmediate();
      const appImManager = await getAppImManager();
      return appImManager.setInnerPeer({peerId: targetPeerId});
    },
    openGift: (gift) => openGiftViewer({gift, peerId}),
    openGroups: () => openMediaSection('groups'),
    openMembers: async() => {
      if(!peerId?.isAnyChat?.()) return;
      closeImmediate();
      const targetSidebar = await getSidebar();
      const {AppChatMembersTab} = await getChatManagementTabs();
      await targetSidebar.createTab(AppChatMembersTab).open(peerId.toChatId());
      targetSidebar.toggleSidebar(true);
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
    openSavedMusic: async() => {
      closeImmediate();
      return openSavedMusic(await getSidebar(), peerId);
    },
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
      if(!backend.model.peer.starsRating(profile?.fullPeer)) return;
      closeImmediate();
      return openStarsRatingPopup({user: profile.peer, userFull: profile.fullPeer});
    },
    report: async() => {
      closeImmediate();
      const {showProfileReport, showPeerReport} = await import('@components/popups/reportAd');
      return peerId.isUser() ? showProfileReport(peerId) : showPeerReport(peerId);
    },
    share: async() => {
      closeImmediate();
      const appImManager = await getAppImManager();
      return openShareContact({
        appImManager,
        contactPeerId: peerId
      });
    }
  };
}

export function openPeerProfileModal({peerId, threadId, sidebar, sourceAvatarEl}) {
  const targetSidebar = sidebar || peekAppSidebarRight();
  return mountOverlayEditModal({
    component: PeerProfileModal,
    owner: 'peer-profile-modal',
    route: peerId ? {resource: 'profiles', id: String(peerId)} : undefined,
    sourceAvatarEl,
    targetAvatarSelector: '.profile-avatar-button',
    createProps: ({close, middleware}) => {
      const controller = createPeerProfileController({
        actions: createPeerProfileModalActions({peerId, threadId, close, sidebar}),
        initialSharedMediaCounters: readSeedSharedMediaCounters(targetSidebar, peerId, threadId),
        peerId,
        threadId
      });
      return {
        controller,
        middleware,
        onClose: () => {
          controller.dispose();
          close();
        }
      };
    }
  });
}
