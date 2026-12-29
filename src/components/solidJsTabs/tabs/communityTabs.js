import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import apiManagerProxy from '@lib/apiManagerProxy';
import removeChatFromCommunity from '@components/communities/removeChatFromCommunity';
import {
  AppChatAdministratorsTab,
  AppEditChatTab,
  AppNewChannelTab,
  AppNewGroupTab,
  AppRemovedUsersTab
} from '@components/solidJsTabs/tabs/chatManagementTabs';
import {createTabBridge} from '@components/solidJsTabs/tabs/tabBridge';

function createCommunityManagementTabBridge(tab) {
  return createTabBridge(tab, {
    container: tab.container,
    content: tab.content,
    title: tab.title,
    scrollable: tab.scrollable,
    middleware: tab.middlewareHelper.get(),
    slider: tab.slider,
    managers: tab.managers
  });
}

function createCommunityManagementManagers(tab) {
  return {
    appCommunitiesManager: tab.managers.appCommunitiesManager,
    appChatsManager: tab.managers.appChatsManager,
    appProfileManager: tab.managers.appProfileManager
  };
}

function createCommunityManagementNavigation(tab) {
  return {
    openCreateCommunity: (peerId) => tab.slider.createTab(AppCreateCommunityTab).open({peerId}),
    openCommunityChatSettings: (options) => tab.slider.createTab(AppCommunityChatSettingsTab).open(options),
    openEditCommunity: (communityId) => tab.slider.createTab(AppEditCommunityTab).open({communityId}),
    openAddChatToCommunity: (communityId) => tab.slider.createTab(AppAddChatToCommunityTab).open({communityId}),
    openNewGroup: (options) => tab.slider.createTab(AppNewGroupTab).open({
      peerIds: [],
      asChannel: true,
      openAfter: false,
      onCreate: options.onCreate
    }),
    openNewChannel: (options) => tab.slider.createTab(AppNewChannelTab).open({
      openAfter: false,
      onCreate: options.onCreate
    }),
    closeTo: async(target) => {
      const targetTab = target === 'editChat' ?
        tab.slider.getTab(AppEditChatTab) :
        tab.slider.getTab(AppEditCommunityTab);
      return !!targetTab && (await tab.slider.closeTabsUntilTab(targetTab));
    },
    openAdministrators: (communityId) => tab.slider.createTab(AppChatAdministratorsTab).open({communityId}),
    openRemovedUsers: (communityId) => tab.slider.createTab(AppRemovedUsersTab).open({communityId}),
    openPendingRequests: (communityId) => tab.slider.createTab(AppCommunityPendingRequestsTab).open({communityId}),
    openLinkedChat: async(options) => {
      const {default: openCommunityLinkedChat} = await import('@components/communities/openCommunityLinkedChat');
      await openCommunityLinkedChat(Object.assign(Object.assign({}, options), {managers: tab.managers}));
    },
    removeLinkedChat: async(options) => {
      return await removeChatFromCommunity(Object.assign(Object.assign({}, options), {managers: tab.managers}));
    },
    sliceToEditChat: async(editCommunityTab) => {
      if(tab.slider.getTab(AppEditChatTab)) {
        tab.slider.sliceTabsUntilTab(AppEditChatTab, editCommunityTab);
      }
    }
  };
}

function createCommunityManagementProps(tab) {
  return {
    tab: createCommunityManagementTabBridge(tab),
    managers: createCommunityManagementManagers(tab),
    navigation: createCommunityManagementNavigation(tab)
  };
}

export const AppAddGroupToCommunityTab = scaffoldVueTab({
  title: 'Community.AddGroup',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/AddGroupToCommunityTab.vue'),
  getComponentProps: async function(payload) {
    return Object.assign(Object.assign({}, createCommunityManagementProps(this)), {
      payload,
      peer: apiManagerProxy.getPeer(payload.peerId)
    });
  }
});

export const AppCreateCommunityTab = scaffoldVueTab({
  title: 'Community.Create',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/CreateCommunityTab.vue'),
  getComponentProps: async function(payload) {
    return Object.assign(Object.assign({}, createCommunityManagementProps(this)), {payload});
  }
});

export const AppCommunityChatSettingsTab = scaffoldVueTab({
  title: (payload) => payload.mode === 'add' ? 'Community.AddChat' : 'Community.ChatSettings',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/CommunityChatSettingsTab.vue'),
  getComponentProps: async function(payload) {
    return Object.assign(Object.assign({}, createCommunityManagementProps(this)), {
      payload,
      peer: apiManagerProxy.getPeer(payload.peerId)
    });
  }
});

export const AppEditCommunityTab = scaffoldVueTab({
  title: 'Community.Edit',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/EditCommunityTab.vue'),
  getComponentProps: async function(payload) {
    return Object.assign(Object.assign({}, createCommunityManagementProps(this)), {payload});
  }
});

export const AppAddChatToCommunityTab = scaffoldVueTab({
  title: 'Community.AddChat',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/AddChatToCommunityTab.vue'),
  getComponentProps: async function(payload) {
    return Object.assign(Object.assign({}, createCommunityManagementProps(this)), {payload});
  }
});

export const AppCommunityPendingRequestsTab = scaffoldVueTab({
  title: 'Community.PendingRequests',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/CommunityPendingRequestsTab.vue'),
  getComponentProps: async function(payload) {
    return Object.assign(Object.assign({}, createCommunityManagementProps(this)), {payload});
  }
});
