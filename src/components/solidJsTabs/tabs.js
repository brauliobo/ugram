import {SliderSuperTab} from '@components/slider';
import {SliderSuperTabEventable} from '@components/sliderTab';
import appDialogsManager from '@lib/appDialogsManager';
import {appImManager} from '@lib/appImManagerInstance';
import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import {tabRegistry} from '@components/solidJsTabs/tabRegistry';
import {setAppSettings} from '@stores/appSettings';
import useHasFoldersSidebar from '@stores/foldersSidebar';
import lottieLoader from '@lib/lottie/lottieLoader';
import {deleteFolder as deleteEditFolder, getEditFolderInitArgs} from '@components/sidebarLeft/tabs/editFolderShared';
import {createArchivedAdapter} from '@components/vueTabs/archivedAdapter';
import {mountLegacyAnimation} from '@components/vueTabs/legacyAnimation';
import appDownloadManager from '@lib/appDownloadManager';
import {openStoriesViewer} from '@components/stories/storyViewerMount';
import {getAppSidebarLeft} from '@components/sidebarLeft/getAppSidebarLeft';
import {createTabBridge} from '@components/solidJsTabs/tabs/tabBridge';
import host from '@/host';

import {
  AppActiveSessionsTab,
  AppPrivacyAndSecurityTab
} from '@components/solidJsTabs/tabs/privacyTabs';
import {
  AppIncludedChatsTab,
  AppSharedFolderTab
} from '@components/solidJsTabs/tabs/chatManagementTabs';
import {
  AppAddGroupToCommunityTab
} from '@components/solidJsTabs/tabs/communityTabs';
import {
  AppTelegramBusinessTab
} from '@components/solidJsTabs/tabs/businessTabs';
import {
  AppArchiveSettingsTab,
  AppDataAndStorageTab,
  AppDownloadsTab,
  AppEditProfileTab,
  AppGeneralSettingsTab,
  AppKeyboardShortcutsTab,
  AppNotificationsTab,
  AppPowerSavingTab,
  AppQuickReactionTab,
  AppSpeakersAndCameraTab,
  AppStickersAndEmojiTab,
  getEditProfileInitArgs
} from '@components/solidJsTabs/tabs/settingsLeafTabs';
import backend from '@backend';

export {AppGroupStickersTab} from '@components/vueTabs/groupStickersNavigation';
export {AppAdminRecentActionsTab, AppEditContactTab} from '@components/vueTabs/chatTopbarNavigation';
export {
  AppUserPermissionsTab,
  openCommunityUserPermissionsTab,
  openUserPermissionsTab
} from '@components/vueTabs/userPermissionsNavigation';

export * from '@components/solidJsTabs/tabs/privacyTabs';
export * from '@components/solidJsTabs/tabs/chatManagementTabs';
export * from '@components/solidJsTabs/tabs/communityTabs';
export * from '@components/solidJsTabs/tabs/settingsLeafTabs';
export * from '@components/solidJsTabs/tabs/businessTabs';

export const AppLanguageTab = scaffoldVueTab({
  title: 'Telegram.LanguageViewController',
  vapor: true,
  getComponentModule: () => import('../vueTabs/LanguageSettingsTab.vue'),
  onOpenAfterTimeout: function() {
    this.header.classList.add('with-border');
    this.container.classList.add('language-container');
  },
  onClose: function() {
    this.header.classList.remove('with-border');
    this.container.classList.remove('language-container');
  }
});

async function prepareSettingsSubTab(fromTab, tabConstructor) {
  const slider = fromTab?.slider;
  if(!slider?.getHistory) {
    return true;
  }
  const history = slider.getHistory();
  const topTab = history[history.length - 1];
  if(topTab instanceof tabConstructor) {
    return false;
  }
  if(history.includes(fromTab) && topTab !== fromTab) {
    return slider.closeTabsUntilTab(fromTab);
  }
  return true;
}

function createSettingsTabOpener(fromTab, tabConstructor) {
  const getInitArgs = tabConstructor.getInitArgs;
  let args = getInitArgs ? Promise.resolve(getInitArgs(fromTab)).then((value) => [value]) : undefined;
  return () => {
    void (async() => {
      if(!(await prepareSettingsSubTab(fromTab, tabConstructor))) {
        return;
      }
      const resolvedArgs = args ? await args : [];
      const subTab = fromTab.slider.createTab(tabConstructor);
      subTab.open(...resolvedArgs);
      if(subTab instanceof SliderSuperTabEventable && getInitArgs) {
        subTab.eventListener.addEventListener('destroyAfter', (promise) => {
          args = promise.then(() => Promise.resolve(getInitArgs(fromTab)).then((value) => [value]));
        });
      }
    })();
  };
}

function createSettingsNavigation(fromTab) {
  return {
    notifications: createSettingsTabOpener(fromTab, AppNotificationsTab),
    data: createSettingsTabOpener(fromTab, AppDataAndStorageTab),
    privacy: createSettingsTabOpener(fromTab, AppPrivacyAndSecurityTab),
    general: createSettingsTabOpener(fromTab, AppGeneralSettingsTab),
    powerSaving: createSettingsTabOpener(fromTab, AppPowerSavingTab),
    archive: createSettingsTabOpener(fromTab, AppArchiveSettingsTab),
    quickReaction: createSettingsTabOpener(fromTab, AppQuickReactionTab),
    folders: createSettingsTabOpener(fromTab, AppChatFoldersTab),
    stickers: createSettingsTabOpener(fromTab, AppStickersAndEmojiTab),
    speakers: createSettingsTabOpener(fromTab, AppSpeakersAndCameraTab),
    language: createSettingsTabOpener(fromTab, AppLanguageTab),
    keyboard: createSettingsTabOpener(fromTab, AppKeyboardShortcutsTab),
    downloads: createSettingsTabOpener(fromTab, AppDownloadsTab),
    business: createSettingsTabOpener(fromTab, AppTelegramBusinessTab),
    activeSessions: ({authorizations, connectedBot, onClose}) => {
      void (async() => {
        if(!(await prepareSettingsSubTab(fromTab, AppActiveSessionsTab))) {
          return;
        }
        const subTab = fromTab.slider.createTab(AppActiveSessionsTab);
        subTab.eventListener.addEventListener('destroy', onClose, {once: true});
        subTab.open({authorizations, connectedBot});
      })();
    },
    editProfile: () => {
      void (async() => {
        if(!(await prepareSettingsSubTab(fromTab, AppEditProfileTab))) {
          return;
        }
        fromTab.slider.createTab(AppEditProfileTab).open(getEditProfileInitArgs(true));
      })();
    }
  };
}

export const AppSettingsTab = scaffoldVueTab({
  title: 'Settings',
  vapor: true,
  getComponentModule: () => import('../vueTabs/SettingsOverviewTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        scrollable: this.scrollable,
        listenerSetter: this.listenerSetter,
        open: createSettingsNavigation(this)
      })
    };
  }
});
tabRegistry.AppSettingsTab = AppSettingsTab;

export const AppEditBotTab = scaffoldVueTab({
  title: 'EditBot.Title',
  getComponentModule: () => import('../vueTabs/EditBotTab.vue'),
  getComponentProps: function(peerId) {
    const tab = createTabBridge(this, {
      container: this.container,
      content: this.content,
      listenerSetter: this.listenerSetter,
      slider: this.slider,
      middlewareHelper: this.middlewareHelper
    });
    const payload = {
      peerId,
      bioMaxLength: backend.session.getLimits().then(({bioLength}) => bioLength)
    };
    return {
      tab,
      payload,
      navigation: {
        openAddCommunity: (nextPeerId) => this.slider.createTab(AppAddGroupToCommunityTab).open({peerId: nextPeerId}),
        openCommunity: (communityId) => appDialogsManager.toggleForumTabByPeerId(
          communityId.toPeerId(true),
          true,
          false
        )
      }
    };
  }
});

function createChatFoldersTabBridge(tab) {
  return createTabBridge(tab, {
    container: tab.container,
    middleware: tab.middlewareHelper.get(),
    listenerSetter: tab.listenerSetter,
    scrollable: tab.scrollable
  });
}

function createChatFoldersNavigation(tab) {
  return {
    openEditFolder: (filter) => tab.slider.createTab(AppEditFolderTab).open(
      Object.assign(Object.assign({}, getEditFolderInitArgs()), {initFilter: filter})
    )
  };
}

async function createChatFoldersSettings(tab) {
  const state = await host.state.get();
  return {
    tabsInSidebar: !!state.settings.tabsInSidebar,
    setTabsInSidebar: async(value) => {
      const [, setHasFoldersSidebar] = useHasFoldersSidebar();
      setHasFoldersSidebar(value);
      await setAppSettings('tabsInSidebar', value);
      const appSidebarLeft = await getAppSidebarLeft();
      appImManager.adjustChatPatternBackground();
      if(!value) {
        appSidebarLeft.showCtrlFTip();
      }
    }
  };
}

function createEditFolderTabBridge(tab) {
  return createTabBridge(tab, {
    container: tab.container,
    title: tab.title,
    middleware: tab.middlewareHelper.get(),
    listenerSetter: tab.listenerSetter
  });
}

function createEditFolderNavigation(tab) {
  return {
    openIncludedChats: (filter, type, onSetFilter) => tab.slider.createTab(AppIncludedChatsTab).open({
      filter,
      type,
      onSetFilter: (nextFilter) => onSetFilter(nextFilter)
    }),
    openSharedFolder: (filter, invite) => tab.slider.createTab(AppSharedFolderTab).open({
      filter,
      chatlistInvite: invite
    })
  };
}

function createMyStoriesTabBridge(tab) {
  return createTabBridge(tab, {
    container: tab.container,
    middleware: tab.middlewareHelper.get(),
    listenerSetter: tab.listenerSetter,
    scrollable: tab.scrollable
  });
}

function createMyStoriesNavigation(tab) {
  return {
    openArchive: (payload) => tab.slider.createTab(AppMyStoriesTab).open(
      Object.assign(Object.assign(Object.assign({}, getMyStoriesInitArgs()), payload), {isArchive: true})
    ),
    openStoryAuthoring: ({peerId, ...options}) => import('@components/stories/storyAuthoring')
      .then(({openStoryAuthoring}) => openStoryAuthoring(Object.assign({peerId}, options))),
    openStory: ({peerId, stories, index, target}) => openStoriesViewer({
      peerId,
      stories,
      index,
      target,
      middleware: tab.middlewareHelper.get()
    }),
    getArchiveCaption: async(chatId) => {
      return (backend.model.peer.isBroadcastChannel(await backend.peers.get(chatId.toPeerId(true)))) ?
        'ProfileStoriesArchiveChannelHint' :
        'ProfileStoriesArchiveGroupHint';
    }
  };
}

function createMyStoriesAdapter(tab, payload) {
  const peerId = payload.chatId ? payload.chatId.toPeerId(true) : backend.session.peekMyId();
  return {
    peerId,
    events: backend.events,
    resolvePreview: (story) => {
      if(backend.model.story.liveStream(story)) return;
      const media = story.media.document || story.media.photo;
      const thumb = backend.model.media.choosePhotoSize(media, 200, 267);
      return appDownloadManager.downloadMediaURL({media, thumb});
    },
    loadAnimation: (container, animationPayload) => mountLegacyAnimation({
      animationData: animationPayload.animationData,
      container,
      isDisposed: () => false,
      loop: false,
      autoplay: false,
      width: 100,
      height: 100
    })
  };
}

function createArchivedTabBridge(tab) {
  return createTabBridge(tab, {
    container: tab.container,
    content: tab.content,
    title: tab.title,
    listenerSetter: tab.listenerSetter,
    scrollable: tab.scrollable
  });
}

function getChatFoldersInitArgs() {
  return {
    animationData: lottieLoader.loadAnimationFromURLManually('Folders_1'),
    filters: backend.folders.list()
  };
}

export const AppChatFoldersTab = Object.assign(scaffoldVueTab({
  title: 'ChatList.Filter.List.Title',
  vapor: true,
  getComponentModule: () => import('../vueTabs/ChatFoldersTab.vue'),
  getComponentProps: async function(payload) {
    return {
      tab: createChatFoldersTabBridge(this),
      payload,
      navigation: createChatFoldersNavigation(this),
      settings: await createChatFoldersSettings(this)
    };
  }
}), {getInitArgs: getChatFoldersInitArgs});

export const AppEditFolderTab = Object.assign(scaffoldVueTab({
  title: 'FilterHeaderEdit',
  getComponentModule: () => import('../vueTabs/EditFolderTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createEditFolderTabBridge(this),
      payload,
      navigation: createEditFolderNavigation(this),
      deleteFolder: deleteEditFolder
    };
  }
}), {
  getInitArgs: getEditFolderInitArgs,
  deleteFolder: deleteEditFolder
});

function getMyStoriesInitArgs() {
  return {
    animationData: lottieLoader.loadAnimationFromURLManually('UtyanStories')
  };
}

export const AppMyStoriesTab = Object.assign(scaffoldVueTab({
  title: (p) => p.isArchive ? 'MyStories.Archive' : 'MyStories.Title',
  vapor: true,
  getComponentModule: () => import('../vueTabs/MyStoriesTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createMyStoriesTabBridge(this),
      payload,
      adapter: createMyStoriesAdapter(this, payload),
      navigation: createMyStoriesNavigation(this)
    };
  }
}), {getInitArgs: getMyStoriesInitArgs});

export const AppArchivedTab = scaffoldVueTab({
  title: 'ArchivedChats',
  vapor: true,
  getComponentModule: () => import('../vueTabs/ArchivedTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createArchivedTabBridge(this),
      payload: payload || {},
      adapter: createArchivedAdapter({
        openSettings: () => this.slider.createTab(AppArchiveSettingsTab).open()
      })
    };
  }
});

// ── 2FA wizard ──────────────────────────────────────────────────────────────
function createTwoFactorTabBridge(tab) {
  return createTabBridge(tab, {container: tab.container});
}

function createTwoFactorNavigation(tab) {
  return {
    openSet: (payload) => tab.slider.createTab(AppTwoStepVerificationSetTab).open(payload),
    openMain: (payload) => tab.slider.createTab(AppTwoStepVerificationTab).open(payload),
    openEnterPassword: (payload) => tab.slider.createTab(AppTwoStepVerificationEnterPasswordTab).open(payload),
    openReEnterPassword: (payload) => tab.slider.createTab(AppTwoStepVerificationReEnterPasswordTab).open(payload),
    openHint: (payload) => tab.slider.createTab(AppTwoStepVerificationHintTab).open(payload),
    openEmail: (payload) => tab.slider.createTab(AppTwoStepVerificationEmailTab).open(payload),
    openEmailConfirmation: (payload) => tab.slider.createTab(AppTwoStepVerificationEmailConfirmationTab).open(payload),
    removeFromHistory: () => {
      const history = tab.slider.getHistory();
      const current = history[history.length - 1];
      if(current instanceof SliderSuperTab) {
        tab.slider.removeTabFromHistory(current);
      }
    },
    sliceToSettings: () => {
      tab.slider.sliceTabsUntilTab(AppSettingsTab, tab);
    },
    sliceToPrivacy: () => {
      tab.slider.sliceTabsUntilTab(AppPrivacyAndSecurityTab, tab);
    },
    sliceToEmail: () => {
      tab.slider.sliceTabsUntilTab(AppTwoStepVerificationEmailTab, tab);
    }
  };
}

export const AppTwoStepVerificationSetTab = scaffoldVueTab({
  title: (p) => p.messageFor === 'password' ? 'TwoStepVerificationPasswordSet' : 'TwoStepVerificationEmailSet',
  vapor: true,
  getComponentModule: () => import('../vueTabs/TwoFactorVerificationSetTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTwoFactorTabBridge(this),
      payload,
      navigation: createTwoFactorNavigation(this)
    };
  }
});

export const AppTwoStepVerificationTab = scaffoldVueTab({
  title: 'TwoStepVerificationTitle',
  vapor: true,
  getComponentModule: () => import('../vueTabs/TwoFactorVerificationTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTwoFactorTabBridge(this),
      payload,
      navigation: createTwoFactorNavigation(this)
    };
  }
});
tabRegistry.AppTwoStepVerificationTab = AppTwoStepVerificationTab;

export const AppTwoStepVerificationEnterPasswordTab = scaffoldVueTab({
  title: (p) => (!backend.model.auth.hasPassword(p.state) || p.plainPassword) ? 'PleaseEnterFirstPassword' : 'PleaseEnterCurrentPassword',
  vapor: true,
  getComponentModule: () => import('../vueTabs/TwoFactorVerificationEnterPasswordTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTwoFactorTabBridge(this),
      payload,
      navigation: createTwoFactorNavigation(this)
    };
  }
});
tabRegistry.AppTwoStepVerificationEnterPasswordTab = AppTwoStepVerificationEnterPasswordTab;

export const AppTwoStepVerificationReEnterPasswordTab = scaffoldVueTab({
  title: 'PleaseReEnterPassword',
  vapor: true,
  getComponentModule: () => import('../vueTabs/TwoFactorVerificationReEnterPasswordTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTwoFactorTabBridge(this),
      payload,
      navigation: createTwoFactorNavigation(this)
    };
  }
});

export const AppTwoStepVerificationHintTab = scaffoldVueTab({
  title: 'TwoStepAuth.SetupHintTitle',
  vapor: true,
  getComponentModule: () => import('../vueTabs/TwoFactorVerificationHintTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTwoFactorTabBridge(this),
      payload,
      navigation: createTwoFactorNavigation(this)
    };
  }
});

export const AppTwoStepVerificationEmailTab = scaffoldVueTab({
  title: 'RecoveryEmailTitle',
  vapor: true,
  getComponentModule: () => import('../vueTabs/TwoFactorVerificationEmailTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTwoFactorTabBridge(this),
      payload,
      navigation: createTwoFactorNavigation(this)
    };
  }
});

export const AppTwoStepVerificationEmailConfirmationTab = scaffoldVueTab({
  title: 'TwoStepAuth.RecoveryTitle',
  vapor: true,
  getComponentModule: () => import('../vueTabs/TwoFactorVerificationEmailConfirmationTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTwoFactorTabBridge(this),
      payload,
      navigation: createTwoFactorNavigation(this)
    };
  }
});
tabRegistry.AppTwoStepVerificationEmailConfirmationTab = AppTwoStepVerificationEmailConfirmationTab;

export const AppPrivateSearchTab = scaffoldVueTab({
  title: 'Search',
  getComponentModule: () => import('../vueTabs/PrivateSearchTab.vue'),
  getComponentProps: function(payload) {
    return {tab: this, payload};
  }
});

export const AppAddMembersTab = scaffoldVueTab({
  title: 'GroupAddMembers',
  getComponentModule: () => import('../vueTabs/AddMembersTab.vue'),
  getComponentProps: function(payload) {
    return {tab: this, payload};
  }
});
AppAddMembersTab.noSame = true;
const _origAddMembersInit = AppAddMembersTab.prototype.init;
AppAddMembersTab.prototype.init = function(payload, overrideTitle) {
  return _origAddMembersInit.call(this, payload, overrideTitle || payload.title);
};
tabRegistry.AppAddMembersTab = AppAddMembersTab;
