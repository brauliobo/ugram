import {appImManager} from '@lib/appImManagerInstance';
import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import {tabRegistry} from '@components/solidJsTabs/tabRegistry';
import rootScope from '@lib/rootScope';
import {createChatAutomationRecipientsPayload} from '@components/vueTabs/chatAutomationActions';
import {getAppSidebarLeft} from '@components/sidebarLeft/getAppSidebarLeft';
import {createTabBridge} from '@components/solidJsTabs/tabs/tabBridge';

function createDirectoryTabProps(tab) {
  return {
    tab: {
      header: tab.header,
      close: () => tab.close(),
      setConfirmationGuard: () => {},
      container: tab.container,
      content: tab.content,
      title: tab.title,
      listenerSetter: tab.listenerSetter,
      managers: tab.managers,
      middleware: tab.middlewareHelper.get(),
      scrollable: tab.scrollable
    }
  };
}

function createAutoDownloadTab(title, kind) {
  return scaffoldVueTab({
    title,
    vapor: true,
    getComponentModule: () => import('@components/vueTabs/AutoDownloadSettingsTab.vue'),
    getComponentProps: () => ({kind})
  });
}

export const AppNotificationsTab = scaffoldVueTab({
  title: 'Telegram.NotificationSettingsViewController',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/NotificationsSettingsTab.vue'),
  getComponentProps: function() {
    return {tab: createTabBridge(this)};
  }
});

export function getEditProfileInitArgs(overwriteConnectedBot) {
  return {
    bioMaxLength: rootScope.managers.apiManager.getLimit('bio'),
    user: rootScope.managers.appUsersManager.getSelf(),
    userFull: rootScope.managers.appProfileManager.getProfile(rootScope.myId.toUserId()),
    connectedBot: rootScope.managers.appBusinessManager.getConnectedBot(overwriteConnectedBot)
  };
}

export const AppChatAutomationTab = scaffoldVueTab({
  title: 'ChatAutomation.Title',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ChatAutomationTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        middleware: this.middlewareHelper.get()
      }),
      connectedBot: payload.connectedBot,
      managers: {
        appBusinessManager: this.managers.appBusinessManager,
        appUsersManager: this.managers.appUsersManager
      },
      navigation: {
        openRecipientsPicker: (options, onSelected) => {
          void this.slider.createTab(tabRegistry.AppAddMembersTab).open(
            createChatAutomationRecipientsPayload(options, onSelected)
          );
        },
        openPeer: (peerId) => {
          void appImManager.setInnerPeer({peerId});
        }
      }
    };
  }
});
AppChatAutomationTab.noSame = true;
tabRegistry.AppChatAutomationTab = AppChatAutomationTab;

export const AppEditProfileTab = scaffoldVueTab({
  title: 'EditAccount.Title',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/EditProfileTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        content: this.content,
        listenerSetter: this.listenerSetter,
        middlewareHelper: this.middlewareHelper,
        managers: this.managers,
        slider: this.slider
      }),
      payload,
      managers: {
        appUsersManager: this.managers.appUsersManager,
        appProfileManager: this.managers.appProfileManager,
        appBusinessManager: this.managers.appBusinessManager,
        appUsernamesManager: this.managers.appUsernamesManager
      },
      eventSource: rootScope,
      navigation: {
        openChatAutomation: (connectedBot) => {
          void this.slider.createTab(AppChatAutomationTab).open({connectedBot});
        }
      }
    };
  }
});
AppEditProfileTab.noSame = true;

export const AppKeyboardShortcutsTab = scaffoldVueTab({
  title: 'KeyboardShortcuts.Title',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/KeyboardShortcutsTab.vue'),
  getComponentProps: function() {
    return {tab: createTabBridge(this)};
  }
});
tabRegistry.AppKeyboardShortcutsTab = AppKeyboardShortcutsTab;

export const AppDownloadsTab = scaffoldVueTab({
  title: 'Downloads',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/DownloadsTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this),
      navigation: {
        openMessage: ({peerId, lastMsgId}) => {
          if(peerId === undefined || peerId === null) {
            return;
          }
          void appImManager.setInnerPeer({peerId, lastMsgId});
        }
      }
    };
  }
});
AppDownloadsTab.noSame = true;

export function openDownloadsTab(slider = getAppSidebarLeft()) {
  if(!slider) {
    return null;
  }
  const tab = slider.createTab(AppDownloadsTab);
  tab.open();
  return tab;
}

export const AppArchiveSettingsTab = scaffoldVueTab({
  title: 'ArchiveSettings',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ArchiveSettingsTab.vue'),
  getComponentProps: function() {
    return {tab: createTabBridge(this)};
  }
});

export const AppBackgroundColorTab = scaffoldVueTab({
  title: 'SetColor',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/BackgroundColorSettingsTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        listenerSetter: this.listenerSetter
      })
    };
  }
});

export const AppChatBackgroundTab = scaffoldVueTab({
  title: 'ChatBackground',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ChatBackgroundSettingsTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        listenerSetter: this.listenerSetter
      }),
      openColor: () => this.slider.createTab(AppBackgroundColorTab).open()
    };
  }
});

export const AppPowerSavingTab = scaffoldVueTab({
  title: 'LiteMode.Title',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/PowerSavingTab.vue'),
  onOpenAfterTimeout: function() {
    this.container.classList.add('power-saving-container');
  }
});

export const AppGeneralSettingsTab = scaffoldVueTab({
  title: 'Telegram.GeneralSettingsViewController',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/GeneralSettingsTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this),
      openChatBackground: () => this.slider.createTab(AppChatBackgroundTab).open(),
      openPowerSaving: () => this.slider.createTab(AppPowerSavingTab).open()
    };
  }
});

export const AppSpeakersAndCameraTab = scaffoldVueTab({
  title: 'AccountSettings.SpeakersAndCamera',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/SpeakersAndCameraTab.vue'),
  onOpenAfterTimeout: function() {
    this.header.classList.add('with-border');
  },
  onClose: function() {
    this.header.classList.remove('with-border');
  }
});

export const AppQuickReactionTab = scaffoldVueTab({
  title: 'DoubleTapSetting',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/QuickReactionTab.vue'),
  onOpenAfterTimeout: function() {
    this.container.classList.add('quick-reaction-container');
  },
  onClose: function() {
    this.container.classList.remove('quick-reaction-container');
  }
});

export const AppStickersAndEmojiTab = scaffoldVueTab({
  title: 'StickersName',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/StickersAndEmojiTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this, {
        openQuickReaction: () => {
          this.slider.createTab(AppQuickReactionTab).open();
        }
      }),
      managers: {
        stickersManager: this.managers.appStickersManager,
        reactionsManager: this.managers.appReactionsManager,
        emojiManager: this.managers.appEmojiManager
      },
      eventSource: rootScope
    };
  },
  onOpenAfterTimeout: function() {
    this.container.classList.add('stickers-emoji-container');
  },
  onClose: function() {
    this.container.classList.remove('stickers-emoji-container');
  }
});

export const AppContactsTab = scaffoldVueTab({
  title: 'Contacts',
  vapor: true,
  getComponentModule: () => import('@components/sidebarLeft/tabs/contacts.vue'),
  getComponentProps: function() {
    return createDirectoryTabProps(this);
  }
});
AppContactsTab.noSame = true;

export const AppCallsTab = scaffoldVueTab({
  title: 'PrivacySettings.VoiceCalls',
  vapor: true,
  getComponentModule: () => import('@components/sidebarLeft/tabs/calls.vue'),
  getComponentProps: function() {
    return createDirectoryTabProps(this);
  }
});
AppCallsTab.noSame = true;

export const AppAutoDownloadPhotoTab = createAutoDownloadTab('AutoDownloadPhotos', 'photo');
export const AppAutoDownloadVideoTab = createAutoDownloadTab('AutoDownloadVideos', 'video');
export const AppAutoDownloadFileTab = createAutoDownloadTab('AutoDownloadFiles', 'file');

export const AppProxySettingsTab = scaffoldVueTab({
  title: 'Proxy Settings',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ProxySettingsTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this, {container: this.container})
    };
  }
});
AppProxySettingsTab.noSame = true;
tabRegistry.AppProxySettingsTab = AppProxySettingsTab;

export const AppDataAndStorageTab = scaffoldVueTab({
  title: 'DataSettings',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/DataStorageTab.vue'),
  getComponentProps: function() {
    return {
      tab: createTabBridge(this),
      openAutoDownload: (kind) => {
        const constructors = {
          photo: AppAutoDownloadPhotoTab,
          video: AppAutoDownloadVideoTab,
          file: AppAutoDownloadFileTab
        };
        this.slider.createTab(constructors[kind]).open();
      },
      openProxySettings: () => {
        this.slider.createTab(AppProxySettingsTab).open();
      }
    };
  }
});
