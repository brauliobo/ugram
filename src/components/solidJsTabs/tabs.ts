import {CancellablePromise} from '@helpers/cancellablePromise';
import {AccountPasskeys, AccountPassword, Authorization, ChannelParticipant, Chat, ChatAdminRights, ChatParticipant, ConnectedBot, DialogFilter, ExportedChatlistInvite, GlobalPrivacySettings, Passkey, WebAuthorization} from '@layer';
import type SidebarSlider from '@components/slider';
import {SliderSuperTab} from '@components/slider';
import {SliderSuperTabEventable} from '@components/sliderTab';
import type {
  SliderSuperTabConstructable,
  SliderSuperTabEventableConstructable
} from '@components/sliderTab';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import type {MyDialogFilter} from '@lib/storages/filters';
import {FormatterArgument, i18n, LangPackKey} from '@lib/langPack';
import {InstanceOf} from '@types';
import {SetStoreFunction} from 'solid-js/store';
import {scaffoldVueTab, type VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import {scaffoldVueTabEventable, type VueTabEventableInstance} from '@components/vueTabs/scaffoldVueTabEventable';
import {SuperTabProvider} from '@components/solidJsTabs/superTabProvider';
import rootScope from '@lib/rootScope';
import useHasFoldersSidebar from '@stores/foldersSidebar';
import type {
  EditProfileManagers,
  EditProfileTabBridge,
  EditProfileTabPayload
} from '@components/vueTabs/editProfileModel';
import {ButtonMenuItemOptionsVerifiable} from '@components/buttonMenu';
import {ChatInvite, ChatInviteActions, getChatInviteLinksInitArgs} from '@components/sidebarRight/tabs/chatInviteLinkShared';
import lottieLoader from '@lib/lottie/lottieLoader';
import {deleteFolder as deleteEditFolder, getEditFolderInitArgs} from '@components/sidebarLeft/tabs/editFolderShared';
import type {AppChatFull} from '@appManagers/appProfileManager';
import type {SettingsNavigationActions, SettingsOverviewTabBridge} from '@components/vueTabs/settingsModel';
import type {PrivacyExceptionPickerOptions} from '@components/privacySectionModel';
import type {PrivacyLeafTabId, PrivacyTabBridge} from '@components/vueTabs/privacyTabsModel';
import type {GlobalPrivacyTabBridge} from '@components/vueTabs/privacyGlobalSettingsController';
import type {ChatBackgroundTabBridge} from '@components/vueTabs/chatBackgroundModel';
import type {PasscodeEnterPasswordPayload, PasskeyTabPayload, PasscodeLockTabBridge} from '@components/vueTabs/passcodeLockModel';
import {createPasscodeActionsBridge} from '@components/vueTabs/passcodeActionsBridge';
import {setQuizHint} from '@components/quizHint';
import type {EditBotPayload, EditBotTabBridge} from '@components/vueTabs/editBotModel';
import type {GroupStickersPayload, GroupStickersManagers} from '@components/vueTabs/groupStickersModel';
import type {EditContactManagers} from '@components/vueTabs/editContactModel';
import type {IncludedChatsTabBridge} from '@components/vueTabs/includedChatsTypes';
import type {
  ChatFoldersManagers,
  ChatFoldersNavigation,
  ChatFoldersPayload,
  ChatFoldersSettings,
  ChatFoldersTabBridge
} from '@components/vueTabs/chatFoldersModel';
import type {
  EditFolderManagers,
  EditFolderNavigation,
  EditFolderPayload,
  EditFolderTabBridge
} from '@components/vueTabs/editFolderModel';
import type {
  MyStoriesNavigation,
  MyStoriesPayload,
  MyStoriesTabBridge
} from '@components/vueTabs/myStoriesModel';
import type {ArchivedPayload, ArchivedTabBridge} from '@components/vueTabs/archivedModel';
import {createArchivedLegacyBridge} from '@components/vueTabs/archivedBridge';
import {createMyStoriesLegacyBridge} from '@components/vueTabs/myStoriesBridge';
import {mountLegacyAnimation} from '@components/vueTabs/legacyAnimation';
import type {
  UserPermissionsChatPayload,
  UserPermissionsManagers,
  UserPermissionsPayload,
  UserPermissionsTabBridge
} from '@components/vueTabs/userPermissionsModel';
import type {SharedFolderPayload, SharedFolderManagers, SharedFolderTabBridge} from '@components/vueTabs/sharedFolderModel';
import {AppGroupPermissionsVueTab} from '@components/vueTabs/groupPermissionsRegistration';
import type {ChatAutomationManagers} from '@components/vueTabs/chatAutomationModel';
import type {
  AdminRecentActionsManagers,
  AdminRecentActionsPayload,
  AdminRecentActionsTabBridge
} from '@components/vueTabs/adminRecentActionsModel';
import type {PrivacyAndSecurityManagers, PrivacyAndSecurityTabPayload} from '@components/vueTabs/privacyAndSecurityModel';
import type {PrivacyAndSecurityTabBridge} from '@components/vueTabs/privacyAndSecurityBridge';
import type {
  CommunityManagementManagers,
  CommunityManagementTabBridge,
  CommunityNavigation
} from '@components/vueTabs/communityManagementModel';
import type {
  EditChatInviteLinkManagers,
  EditChatInviteLinkPayload,
  EditChatInviteLinkTabBridge
} from '@components/vueTabs/editChatInviteLinkModel';
import type {
  ChatInviteLinkManagers,
  ChatInviteLinkNavigation,
  ChatInviteLinkPayload,
  ChatInviteLinkTabBridge,
  ChatInviteLinksManagers,
  ChatInviteLinksNavigation,
  ChatInviteLinksPayload,
  ChatInviteLinksTabBridge
} from '@components/vueTabs/inviteLinksModel';
import type {EditChatManagers, EditChatNavigation, EditChatPayload, EditChatTabBridge} from '@components/vueTabs/editChatModel';
import type {AddMembersTabPayload} from '@components/vueTabs/addMembersModel';
import type {PrivateSearchTabPayload} from '@components/vueTabs/privateSearchModel';
import type {
  TwoFactorEmailConfirmationPayload,
  TwoFactorEmailPayload,
  TwoFactorEnterPasswordPayload,
  TwoFactorHintPayload,
  TwoFactorMainPayload,
  TwoFactorManagers,
  TwoFactorNavigation,
  TwoFactorReEnterPasswordPayload,
  TwoFactorSetPayload,
  TwoFactorTabBridge
} from '@components/vueTabs/twoFactorAuthModel';
import apiManagerProxy from '@lib/apiManagerProxy';
import PopupElement from '@components/popups';


export const AppPasscodeLockTab =
  scaffoldVueTab({
    title: 'PasscodeLock.Title',
    getComponentModule: () => import('../vueTabs/PasscodeLockTab.vue'),
    getComponentProps: function() {
      const actions = createPasscodeActionsBridge();
      const owner = this;
      const makeHint = (title: LangPackKey, target: {scrollable: {container: HTMLElement}} = owner) => setQuizHint({
        appendTo: target.scrollable.container,
        duration: 2500,
        from: 'bottom',
        textElement: i18n(title),
        icon: 'premium_lock',
        canCloseOnPeerChange: false
      });
      const tab: PasscodeLockTabBridge = {
        container: this.container,
        close: () => this.close(),
        openEnterPassword: (payload: PasscodeEnterPasswordPayload, title?: LangPackKey) => {
          void this.slider.createTab(AppPasscodeEnterPasswordTab).open(payload, title);
        },
        finishEnterPassword: (tab) => {
          tab.slider.sliceTabsUntilTab(AppPasscodeLockTab, tab);
        },
        showHint: makeHint,
        getPrivacyTab: () => this.slider.getTab(AppPrivacyAndSecurityTab)
      };
      return {tab, passcodeActions: actions};
    },
    onOpenAfterTimeout: async function() {
      // Remove the previous enter password tab
      this.slider.sliceTabsUntilTab(
        SuperTabProvider.allTabs.AppPrivacyAndSecurityTab,
        this
      );
    }
  });


export const AppPasscodeEnterPasswordTab =
  scaffoldVueTab<PasscodeEnterPasswordPayload>({
    title: 'PasscodeLock.Title',
    getComponentModule: () => import('../vueTabs/PasscodeEnterPasswordTab.vue'),
    getComponentProps: function() {
      return {
        tab: this,
        passcodeActions: createPasscodeActionsBridge()
      };
    }
  });


type AppPrivacyMessagesTabPayload = {
  onSaved: (globalPrivacy: CancellablePromise<GlobalPrivacySettings.globalPrivacySettings>) => void;
};

export const AppPrivacyMessagesTab =
  scaffoldVueTab<AppPrivacyMessagesTabPayload>({
    title: 'PrivacyMessages',
    getComponentModule: () => import('../vueTabs/PrivacyMessagesTab.vue'),
    getComponentProps: function(payload) {
      const baseTab = createPrivacyTabProps(this, 'about').tab;
      return {
        tab: {
          ...baseTab,
          onSaved: (promise: Promise<GlobalPrivacySettings.globalPrivacySettings>) => {
            payload.onSaved(promise as CancellablePromise<GlobalPrivacySettings.globalPrivacySettings>);
          }
        }
      };
    }
  });


type AppDirectMessagesTabPayload = {
  chat: Chat.channel;
};

export const AppDirectMessagesTab =
  scaffoldVueTab<AppDirectMessagesTabPayload>({
    title: 'ChannelDirectMessages.Settings.Title',
    getComponentModule: () => import('../vueTabs/DirectMessagesTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          content: this.content,
          title: this.title,
          listenerSetter: this.listenerSetter,
          scrollable: this.scrollable
        },
        payload,
        managers: {
          appChatsManager: this.managers.appChatsManager
        }
      };
    }
  });


export const AppNotificationsTab =
  scaffoldVueTab({
    title: 'Telegram.NotificationSettingsViewController',
    getComponentModule: () => import('../vueTabs/NotificationsSettingsTab.vue'),
    getComponentProps: function() {
      const tab: VueTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        }
      };

      return {tab};
    }
  });


export function getEditProfileInitArgs(overwriteConnectedBot?: boolean): Omit<EditProfileTabPayload, 'focusOn'> {
  return {
    bioMaxLength: rootScope.managers.apiManager.getLimit('bio'),
    user: rootScope.managers.appUsersManager.getSelf(),
    userFull: rootScope.managers.appProfileManager.getProfile(rootScope.myId.toUserId()),
    connectedBot: rootScope.managers.appBusinessManager.getConnectedBot(overwriteConnectedBot)
  };
}

export const AppEditProfileTab =
  scaffoldVueTab<EditProfileTabPayload>({
    title: 'EditAccount.Title',
    getComponentModule: () => import('../vueTabs/EditProfileTab.vue'),
    getComponentProps: function(payload) {
      const tab: EditProfileTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        content: this.content,
        listenerSetter: this.listenerSetter,
        middlewareHelper: this.middlewareHelper,
        managers: this.managers,
        slider: this.slider
      };
      const managers: EditProfileManagers = {
        appUsersManager: this.managers.appUsersManager,
        appProfileManager: this.managers.appProfileManager,
        appBusinessManager: this.managers.appBusinessManager
      };

      return {
        tab,
        payload,
        managers,
        eventSource: rootScope,
        openChatAutomation: (connectedBot: ConnectedBot.connectedBot | undefined) => {
          void this.slider.createTab(AppChatAutomationTab).open({connectedBot});
        }
      };
    }
  });
(AppEditProfileTab as any).noSame = true;


type AppChatAutomationTabPayload = {
  connectedBot?: ConnectedBot.connectedBot
};

export const AppChatAutomationTab =
  scaffoldVueTab<AppChatAutomationTabPayload>({
    title: 'ChatAutomation.Title',
    getComponentModule: () => import('../vueTabs/ChatAutomationTab.vue'),
    getComponentProps: async function(payload) {
      const {createChatAutomationLegacyBridge} = await import('@components/vueTabs/chatAutomationBridge');
      const middleware = this.middlewareHelper.get();
      const tab = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        middleware,
        slider: this.slider
      };
      const managers: ChatAutomationManagers = {
        appBusinessManager: this.managers.appBusinessManager,
        appUsersManager: this.managers.appUsersManager
      };

      return {
        tab,
        connectedBot: payload.connectedBot,
        managers,
        primitives: createChatAutomationLegacyBridge({
          slider: this.slider,
          middleware,
          managers: this.managers
        })
      };
    }
  });
(AppChatAutomationTab as any).noSame = true;


export const AppKeyboardShortcutsTab =
  scaffoldVueTab({
    title: 'KeyboardShortcuts.Title',
    getComponentModule: () => import('../vueTabs/KeyboardShortcutsTab.vue'),
    getComponentProps: function() {
      const tab: VueTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        }
      };

      return {tab};
    }
  });


type AppAdminRecentActionsTabPayload = AdminRecentActionsPayload;

export const AppAdminRecentActionsTab =
  scaffoldVueTab<AppAdminRecentActionsTabPayload>({
    title: 'RecentActions',
    getComponentModule: () => import('../vueTabs/AdminRecentActionsTab.vue'),
    getComponentProps: async function(payload) {
      const {createAdminRecentActionsLegacyBridge} = await import('@components/vueTabs/adminRecentActionsBridge');
      const tab: AdminRecentActionsTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        content: this.content,
        scrollable: this.scrollable,
        slider: this.slider,
        managers: this.managers
      };
      const managers: AdminRecentActionsManagers = {
        appChatsManager: this.managers.appChatsManager,
        appProfileManager: this.managers.appProfileManager
      };

      return {
        tab,
        payload,
        bridge: createAdminRecentActionsLegacyBridge(this),
        managers
      };
    }
  });


export const AppPasskeysTab =
  scaffoldVueTab<PasskeyTabPayload>({
    title: 'Privacy.Passkeys',
    getComponentModule: () => import('../vueTabs/PasskeysTab.vue'),
    getComponentProps: function(payload) {
      return {
        payload,
        managers: {accountManager: this.managers.appAccountManager},
        maxPasskeys: this.managers.apiManager.getAppConfig().then((config) => config.passkeys_account_passkeys_max || 0)
      };
    }
  });

type AppMessagesAutoDeleteTabPayload = {
  period: number;
  onSaved: (period: number) => void;
};

export const AppMessagesAutoDeleteTab =
  scaffoldVueTab<AppMessagesAutoDeleteTabPayload>({
    title: 'AutoDeleteMessages',
    getComponentModule: () => import('../vueTabs/AutoDeleteMessagesTab.vue'),
    getComponentProps: function(payload) {
      const tab: VueTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        }
      };

      return {
        tab,
        payload,
        managers: {
          appPrivacyManager: this.managers.appPrivacyManager
        }
      };
    }
  });

export const AppArchiveSettingsTab =
  scaffoldVueTab({
    title: 'ArchiveSettings',
    getComponentModule: () => import('../vueTabs/ArchiveSettingsTab.vue'),
    getComponentProps: function() {
      const tab: VueTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        }
      };

      return {tab};
    }
  });

export const AppGeneralSettingsTab =
  scaffoldVueTab({
    title: 'Telegram.GeneralSettingsViewController',
    getComponentModule: () => import('../vueTabs/GeneralSettingsTab.vue'),
    getComponentProps: function() {
      const tab: VueTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        }
      };

      return {
        tab,
        openChatBackground: () => this.slider.createTab(AppChatBackgroundTab).open(),
        openPowerSaving: () => this.slider.createTab(AppPowerSavingTab).open()
      };
    }
  });


export const AppChatBackgroundTab =
  scaffoldVueTab({
    title: 'ChatBackground',
    getComponentModule: () => import('../vueTabs/ChatBackgroundSettingsTab.vue'),
    getComponentProps: function() {
      const tab: ChatBackgroundTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        listenerSetter: this.listenerSetter
      };

      return {
        tab,
        openColor: () => this.slider.createTab(AppBackgroundColorTab).open()
      };
    }
  });


export const AppLanguageTab =
  scaffoldVueTab({
    title: 'Telegram.LanguageViewController',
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


export const AppSpeakersAndCameraTab =
  scaffoldVueTab({
    title: 'AccountSettings.SpeakersAndCamera',
    getComponentModule: () => import('../vueTabs/SpeakersAndCameraTab.vue'),
    onOpenAfterTimeout: function() {
      this.header.classList.add('with-border');
    },
    onClose: function() {
      this.header.classList.remove('with-border');
    }
  });


type SettingsTabConstructor = SliderSuperTabConstructable & {
  getInitArgs?: (fromTab: SliderSuperTab) => unknown
};

function createSettingsTabOpener(fromTab: SliderSuperTab, tabConstructor: SettingsTabConstructor) {
  const getInitArgs = tabConstructor.getInitArgs;
  let args = getInitArgs ? Promise.resolve(getInitArgs(fromTab)).then((value) => [value]) : undefined;

  return () => {
    void (async() => {
      const resolvedArgs = args ? await args : [];
      const subTab = fromTab.slider.createTab(tabConstructor);
      subTab.open(...resolvedArgs);

      if(subTab instanceof SliderSuperTabEventable && getInitArgs) {
        subTab.eventListener.addEventListener('destroyAfter', (promise: Promise<void>) => {
          args = promise.then(() => Promise.resolve(getInitArgs(fromTab)).then((value) => [value]));
        });
      }
    })();
  };
}

function createSettingsNavigation(fromTab: SliderSuperTab): SettingsNavigationActions {
  return {
    notifications: createSettingsTabOpener(fromTab, AppNotificationsTab),
    data: createSettingsTabOpener(fromTab, AppDataAndStorageTab),
    privacy: createSettingsTabOpener(fromTab, AppPrivacyAndSecurityTab),
    general: createSettingsTabOpener(fromTab, AppGeneralSettingsTab),
    ugram: createSettingsTabOpener(fromTab, AppUgramSettingsTab),
    powerSaving: createSettingsTabOpener(fromTab, AppPowerSavingTab),
    archive: createSettingsTabOpener(fromTab, AppArchiveSettingsTab),
    quickReaction: createSettingsTabOpener(fromTab, AppQuickReactionTab),
    folders: createSettingsTabOpener(fromTab, AppChatFoldersTab),
    stickers: createSettingsTabOpener(fromTab, AppStickersAndEmojiTab),
    speakers: createSettingsTabOpener(fromTab, AppSpeakersAndCameraTab),
    language: createSettingsTabOpener(fromTab, AppLanguageTab),
    keyboard: createSettingsTabOpener(fromTab, AppKeyboardShortcutsTab),
    activeSessions: ({authorizations, connectedBot, onClose}) => {
      const subTab = fromTab.slider.createTab(AppActiveSessionsTab);
      subTab.eventListener.addEventListener('destroy', onClose, {once: true});
      subTab.open({authorizations, connectedBot});
    },
    editProfile: () => {
      fromTab.slider.createTab(AppEditProfileTab).open(getEditProfileInitArgs(true));
    }
  };
}

export const AppSettingsTab =
  scaffoldVueTab({
    title: 'Settings',
    getComponentModule: () => import('../vueTabs/SettingsOverviewTab.vue'),
    getComponentProps: function() {
      const tab: SettingsOverviewTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        scrollable: this.scrollable,
        listenerSetter: this.listenerSetter,
        open: createSettingsNavigation(this)
      };

      return {tab};
    }
  });


export const AppUgramSettingsTab =
  scaffoldVueTab({
    title: 'Ugram.Settings.Title',
    getComponentModule: () => import('../vueTabs/UgramSettingsTab.vue')
  });


export const AppQuickReactionTab =
  scaffoldVueTab({
    title: 'DoubleTapSetting',
    getComponentModule: () => import('../vueTabs/QuickReactionTab.vue'),
    onOpenAfterTimeout: function() {
      this.container.classList.add('quick-reaction-container');
    },
    onClose: function() {
      this.container.classList.remove('quick-reaction-container');
    }
  });


export const AppStickersAndEmojiTab =
  scaffoldVueTab({
    title: 'StickersName',
    getComponentModule: () => import('../vueTabs/StickersAndEmojiTab.vue'),
    getComponentProps: function() {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          openQuickReaction: () => {
            this.slider.createTab(AppQuickReactionTab).open();
          }
        }
      };
    },
    onOpenAfterTimeout: function() {
      this.container.classList.add('stickers-emoji-container');
    },
    onClose: function() {
      this.container.classList.remove('stickers-emoji-container');
    }
  });


export const AppContactsTab =
  scaffoldVueTab({
    title: 'Contacts',
    getComponentModule: () => import('../sidebarLeft/tabs/contacts.vue'),
    getComponentProps: function() {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: () => {},
          container: this.container,
          content: this.content,
          title: this.title,
          listenerSetter: this.listenerSetter,
          managers: this.managers,
          middleware: this.middlewareHelper.get(),
          scrollable: this.scrollable
        }
      };
    }
  });
(AppContactsTab as any).noSame = true;


export const AppCallsTab =
  scaffoldVueTab({
    title: 'PrivacySettings.VoiceCalls',
    getComponentModule: () => import('../sidebarLeft/tabs/calls.vue'),
    getComponentProps: function() {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: () => {},
          container: this.container,
          content: this.content,
          title: this.title,
          listenerSetter: this.listenerSetter,
          managers: this.managers,
          middleware: this.middlewareHelper.get(),
          scrollable: this.scrollable
        }
      };
    }
  });
(AppCallsTab as any).noSame = true;


export const AppPowerSavingTab =
  scaffoldVueTab({
    title: 'LiteMode.Title',
    getComponentModule: () => import('../vueTabs/PowerSavingTab.vue'),
    onOpenAfterTimeout: function() {
      this.container.classList.add('power-saving-container');
    }
  });


type AppBlockedUsersTabPayload = {
  peerIds: PeerId[];
};

export const AppBlockedUsersTab =
  scaffoldVueTab<AppBlockedUsersTabPayload>({
    title: 'BlockedUsers',
    getComponentModule: () => import('../sidebarLeft/tabs/blockedUsers.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: () => {},
          container: this.container,
          content: this.content,
          listenerSetter: this.listenerSetter,
          managers: this.managers,
          middleware: this.middlewareHelper.get(),
          scrollable: this.scrollable
        },
        peerIds: payload.peerIds
      };
    },
    onOpenAfterTimeout: function() {
      this.scrollable.onScroll();
    }
  });


type AppNewChannelTabPayload = {
  onCreate?: (chatId: ChatId) => MaybePromise<void>,
  openAfter?: boolean
};

export const AppNewChannelTab =
  scaffoldVueTab<AppNewChannelTabPayload>({
    title: 'NewChannel',
    getComponentModule: () => import('../vueTabs/NewChannelTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          content: this.content,
          slider: this.slider
        },
        payload,
        managers: this.managers.appChatsManager
      };
    }
  });
(AppNewChannelTab as any).noSame = true;


export const AppBackgroundColorTab =
  scaffoldVueTab({
    title: 'SetColor',
    getComponentModule: () => import('../vueTabs/BackgroundColorSettingsTab.vue'),
    getComponentProps: function() {
      const tab: ChatBackgroundTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        listenerSetter: this.listenerSetter
      };

      return {tab};
    }
  });


type AppNewGroupTabPayload = {
  peerIds: PeerId[],
  isGeoChat?: boolean,
  onCreate?: (chatId: ChatId) => MaybePromise<void>,
  openAfter?: boolean,
  title?: string,
  asChannel?: boolean
};

export const AppNewGroupTab =
  scaffoldVueTab<AppNewGroupTabPayload>({
    title: 'NewGroup',
    getComponentModule: () => import('../vueTabs/NewGroupTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          title: this.title,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          content: this.content,
          slider: this.slider,
          middleware: this.middlewareHelper.get()
        },
        payload,
        managers: {
          chats: this.managers.appChatsManager,
          users: this.managers.appUsersManager
        },
        navigation: {
          openChat: (chatId: ChatId) => {
            return import('@lib/appImManager').then(({default: appImManager}) => appImManager.setInnerPeer({peerId: chatId.toPeerId(true)}));
          }
        }
      };
    }
  });
(AppNewGroupTab as any).noSame = true;


function createPrivacyTabProps(tab: SliderSuperTab, tabId: PrivacyLeafTabId) {
  const bridge: PrivacyTabBridge = {
    header: tab.header,
    close: () => tab.close(),
    setConfirmationGuard: (guard) => {
      tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
    },
    container: tab.container,
    openException: (options: PrivacyExceptionPickerOptions) => {
      tab.slider.createTab(AppAddMembersTab).open({
        type: 'privacy',
        skippable: true,
        title: options.title,
        placeholder: 'PrivacyModal.Search.Placeholder',
        takeOut: options.onSelected,
        selectedPeerIds: options.selectedPeerIds,
        selectedExtras: options.selectedExtras
      });
    }
  };

  return {tab: bridge, tabId};
}

// ─── Privacy sub-tabs (Vue leaves use their lifecycle to save on close) ───

export const AppPrivacyAboutTab =
  scaffoldVueTab({
    title: 'UserBio',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function() {
      return createPrivacyTabProps(this, 'about');
    }
  });

export const AppPrivacyCallsTab =
  scaffoldVueTab({
    title: 'PrivacySettings.VoiceCalls',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function() {
      return createPrivacyTabProps(this, 'calls');
    }
  });

export const AppPrivacyVoicesTab =
  scaffoldVueTab({
    title: 'PrivacyVoiceMessages',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function() {
      return createPrivacyTabProps(this, 'voices');
    }
  });

export const AppPrivacyAddToGroupsTab =
  scaffoldVueTab({
    title: 'PrivacySettings.Groups',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function() {
      return createPrivacyTabProps(this, 'addToGroups');
    }
  });

export const AppPrivacyBirthdayTab =
  scaffoldVueTab({
    title: 'Birthday',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function() {
      return createPrivacyTabProps(this, 'birthday');
    }
  });

export const AppPrivacyForwardMessagesTab =
  scaffoldVueTab({
    title: 'PrivacySettings.Forwards',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function() {
      return createPrivacyTabProps(this, 'forwardMessages');
    }
  });

export const AppPrivacyProfilePhotoTab =
  scaffoldVueTab({
    title: 'PrivacyProfilePhoto',
    getComponentModule: () => import('../vueTabs/PrivacyProfilePhotoTab.vue'),
    getComponentProps: function() {
      return {
        tab: createPrivacyTabProps(this, 'profilePhoto').tab,
        managers: {
          appProfileManager: this.managers.appProfileManager
        }
      };
    }
  });

export const AppPrivacySavedMusicTab =
  scaffoldVueTab({
    title: 'PrivacySavedMusic',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function() {
      return createPrivacyTabProps(this, 'savedMusic');
    }
  });

export const AppPrivacyPhoneNumberTab =
  scaffoldVueTab({
    title: 'PrivacyPhone',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function() {
      return createPrivacyTabProps(this, 'phoneNumber');
    }
  });

type AppPrivacyGlobalTabEvents = {
  privacy: (globalPrivacy: Promise<GlobalPrivacySettings>) => void
};

type PrivacyGlobalTabInstance = VueTabEventableInstance<GlobalPrivacySettings, AppPrivacyGlobalTabEvents>;

function createPrivacyGlobalTabProps(tab: PrivacyGlobalTabInstance) {
  const bridge: GlobalPrivacyTabBridge = {
    ...createPrivacyTabProps(tab, 'about').tab,
    openException: (options) => {
      tab.slider.createTab(AppAddMembersTab).open({
        type: 'privacy',
        skippable: true,
        title: options.title,
        placeholder: 'PrivacyModal.Search.Placeholder',
        takeOut: options.onSelected,
        selectedPeerIds: options.selectedPeerIds,
        selectedExtras: options.selectedExtras,
        extraCategories: options.allowMiniApps ? [{
          key: 'miniapps',
          icon: 'bot_filled' as Icon,
          text: 'PrivacyMiniApps' as LangPackKey,
          statusLangKey: 'PrivacyMiniAppsStatus' as LangPackKey
        }] : undefined
      });
    },
    onPrivacySaved: (promise) => tab.eventListener.dispatchEvent('privacy', promise)
  };

  return {
    tab: bridge,
    globalPrivacy: tab.payload
  };
}

export const AppPrivacyLastSeenTab =
  scaffoldVueTabEventable<GlobalPrivacySettings, AppPrivacyGlobalTabEvents>({
    title: 'PrivacyLastSeen',
    getComponentModule: () => import('../vueTabs/PrivacyLastSeenTab.vue'),
    getComponentProps: function() {
      return createPrivacyGlobalTabProps(this);
    }
  });

export const AppPrivacyGiftsTab =
  scaffoldVueTabEventable<GlobalPrivacySettings, AppPrivacyGlobalTabEvents>({
    title: 'PrivacyGifts',
    getComponentModule: () => import('../vueTabs/PrivacyGiftsTab.vue'),
    getComponentProps: function() {
      return createPrivacyGlobalTabProps(this);
    }
  });


type AppActiveSessionsTabPayload = {
  authorizations: Authorization.authorization[];
  connectedBot?: ConnectedBot.connectedBot;
};

export const AppActiveSessionsTab =
  scaffoldVueTabEventable<AppActiveSessionsTabPayload>({
    title: 'SessionsTitle',
    getComponentModule: () => import('../vueTabs/ActiveSessionsTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          middleware: this.middlewareHelper.get(),
          openConnectedBot: (connectedBot: ConnectedBot.connectedBot) => {
            void this.slider.createTab(AppConnectedBotSessionTab).open({connectedBot});
          }
        },
        authorizations: payload.authorizations,
        connectedBot: payload.connectedBot
      };
    }
  });

type AppConnectedBotSessionTabPayload = {
  connectedBot: ConnectedBot.connectedBot;
};

export const AppConnectedBotSessionTab =
  scaffoldVueTabEventable<AppConnectedBotSessionTabPayload>({
    title: 'ChatAutomation.Session',
    getComponentModule: () => import('../vueTabs/ConnectedBotSessionTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          middleware: this.middlewareHelper.get()
        },
        connectedBot: payload.connectedBot,
        managers: {
          appBusinessManager: this.managers.appBusinessManager
        },
        navigation: {
          openAutomation: (connectedBot: ConnectedBot.connectedBot) => {
            void this.slider.createTab(AppChatAutomationTab).open({connectedBot});
          },
          openProfile: (peerId: PeerId) => {
            void import('@lib/appImManager').then(({default: appImManager}) => {
              appImManager.setInnerPeer({peerId});
            });
          }
        }
      };
    }
  });

export const AppActiveWebSessionsTab =
  scaffoldVueTabEventable<WebAuthorization[]>({
    title: 'WebSessionsTitle',
    getComponentModule: () => import('../vueTabs/ActiveWebSessionsTab.vue'),
    getComponentProps: function(authorizations) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          middleware: this.middlewareHelper.get()
        },
        authorizations
      };
    }
  });


// ─── Data and storage + its auto-download sub-tabs ───

type LegacyAutoDownloadTabConstructor = SliderSuperTabEventableConstructable;

export const AppAutoDownloadPhotoTab =
  scaffoldVueTab({
    title: 'AutoDownloadPhotos',
    getComponentModule: () => import('../vueTabs/AutoDownloadSettingsTab.vue'),
    getComponentProps: () => ({kind: 'photo'})
  }) as unknown as LegacyAutoDownloadTabConstructor;

export const AppAutoDownloadVideoTab =
  scaffoldVueTab({
    title: 'AutoDownloadVideos',
    getComponentModule: () => import('../vueTabs/AutoDownloadSettingsTab.vue'),
    getComponentProps: () => ({kind: 'video'})
  }) as unknown as LegacyAutoDownloadTabConstructor;

export const AppAutoDownloadFileTab =
  scaffoldVueTab({
    title: 'AutoDownloadFiles',
    getComponentModule: () => import('../vueTabs/AutoDownloadSettingsTab.vue'),
    getComponentProps: () => ({kind: 'file'})
  }) as unknown as LegacyAutoDownloadTabConstructor;

export const AppDataAndStorageTab =
  scaffoldVueTab({
    title: 'DataSettings',
    getComponentModule: () => import('../vueTabs/DataStorageTab.vue'),
    getComponentProps: function() {
      const tab: VueTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        }
      };

      return {
        tab,
        openAutoDownload: (kind: 'photo' | 'video' | 'file') => {
          const constructors = {
            photo: AppAutoDownloadPhotoTab,
            video: AppAutoDownloadVideoTab,
            file: AppAutoDownloadFileTab
          };
          this.slider.createTab(constructors[kind]).open();
        }
      };
    }
  }) as unknown as typeof AppAutoDownloadPhotoTab;


// ─── Right sidebar ───

type AppRemovedUsersTabPayload =
  | {chatId: ChatId}
  | {communityId: ChatId};

export const AppRemovedUsersTab =
  scaffoldVueTabEventable<AppRemovedUsersTabPayload>({
    title: 'ChannelBlacklist',
    getComponentModule: () => import('../vueTabs/RemovedUsersTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          content: this.content,
          middleware: this.middlewareHelper.get(),
          managers: this.managers,
          slider: this.slider
        },
        payload
      };
    }
  });

export const AppGifsTab =
  scaffoldVueTab({
    title: 'SearchGifsTitle',
    getComponentModule: () => import('../vueTabs/GifsTab.vue'),
    getComponentProps: function() {
      return {
        tab: {
          container: this.container,
          title: this.title,
          listenerSetter: this.listenerSetter,
          scrollable: this.scrollable
        },
        managers: {
          appUsersManager: this.managers.appUsersManager,
          appInlineBotsManager: this.managers.appInlineBotsManager
        },
        navigation: {
          ensureSidebarOpen: () => import('@components/sidebarRight').then(({default: appSidebarRight}) => appSidebarRight.toggleSidebar(true)),
          sendDocument: (document: DocId, target: HTMLElement) => import('@lib/appImManager').then(({default: appImManager}) => appImManager.chat.input.sendMessageWithDocument({document, target})),
          closeSidebar: () => import('@components/sidebarRight').then(({default: appSidebarRight}) => appSidebarRight.onCloseBtnClick()),
          closeAfterSend: () => import('@helpers/mediaSizes').then(({default: mediaSizes}) => mediaSizes.isMobile)
        }
      };
    }
  });

export const AppChatRequestsTab =
  scaffoldVueTabEventable<ChatId, {finish: (changedLength: number) => void}>({
    title: 'MemberRequests',
    getComponentModule: () => import('../vueTabs/ChatRequestsTab.vue'),
    getComponentProps: function(chatId) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          title: this.title,
          middleware: this.middlewareHelper.get(),
          eventListener: this.eventListener
        },
        chatId,
        managers: {
          appChatInvitesManager: this.managers.appChatInvitesManager,
          appChatsManager: this.managers.appChatsManager
        },
        navigation: {
          openPeer: async(peerId: PeerId) => {
            const {default: appImManager} = await import('@lib/appImManager');
            await appImManager.setInnerPeer({peerId});
          }
        }
      };
    }
  });

export const AppChatReactionsTab =
  scaffoldVueTabEventable<{chatId: ChatId}>({
    title: 'Reactions',
    getComponentModule: () => import('../vueTabs/ChatReactionsTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container
        },
        chatId: payload.chatId,
        managers: {
          reactionsManager: this.managers.appReactionsManager,
          profileManager: this.managers.appProfileManager,
          chatsManager: this.managers.appChatsManager
        }
      };
    }
  });

export const AppChatMembersTab =
  scaffoldVueTabEventable<ChatId>({
    title: 'GroupMembers',
    getComponentModule: () => import('../vueTabs/ChatMembersTab.vue'),
    getComponentProps: function(chatId) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          content: this.content,
          title: this.title,
          scrollable: this.scrollable,
          slider: this.slider,
          middleware: this.middlewareHelper.get(),
          listenerSetter: this.listenerSetter,
          managers: this.managers
        },
        chatId,
        selectorManagers: this.managers
      };
    }
  });

type AppGroupStickersTabPayload = GroupStickersPayload;

export const AppGroupStickersTab =
  scaffoldVueTab<AppGroupStickersTabPayload>({
    title: ({isEmoji}) => isEmoji ? 'GroupEmojiPack' : 'GroupStickers',
    getComponentModule: () => import('../vueTabs/GroupStickersTab.vue'),
    getComponentProps: function(payload) {
      const tab = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        title: this.title,
        middleware: this.middlewareHelper.get(),
        slider: this.slider,
        managers: this.managers
      };
      const managers: GroupStickersManagers = {
        appChatsManager: this.managers.appChatsManager,
        appProfileManager: this.managers.appProfileManager,
        appStickersManager: this.managers.appStickersManager,
        getAppConfig: () => this.managers.apiManager.getAppConfig()
      };

      return {tab, payload, managers, eventSource: rootScope};
    }
  });

type AppChatAdministratorsTabPayload =
  | {chatId: ChatId}
  | {communityId: ChatId};

export const AppChatAdministratorsTab =
  scaffoldVueTabEventable<AppChatAdministratorsTabPayload>({
    title: 'PeerInfo.Administrators',
    getComponentModule: () => import('../vueTabs/ChatAdministratorsTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          content: this.content,
          middleware: this.middlewareHelper.get(),
          managers: this.managers,
          slider: this.slider
        },
        payload
      };
    }
  });

export const AppEditBotTab =
  scaffoldVueTab<PeerId>({
    title: 'EditBot.Title',
    getComponentModule: () => import('../vueTabs/EditBotTab.vue'),
    getComponentProps: function(peerId) {
      const tab: EditBotTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        content: this.content,
        listenerSetter: this.listenerSetter,
        slider: this.slider,
        managers: this.managers,
        middlewareHelper: this.middlewareHelper
      };
      const payload: EditBotPayload = {
        peerId,
        bioMaxLength: this.managers.apiManager.getLimit('bio')
      };

      return {
        tab,
        payload,
        managers: {
          appUsersManager: this.managers.appUsersManager,
          appProfileManager: this.managers.appProfileManager,
          appCommunitiesManager: this.managers.appCommunitiesManager
        }
      };
    }
  });

export const AppEditContactTab =
  scaffoldVueTab<PeerId>({
    title: 'Edit',
    getComponentModule: () => import('../vueTabs/EditContactTab.vue'),
    getComponentProps: function(peerId) {
      const tab = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        content: this.content,
        title: this.title,
        listenerSetter: this.listenerSetter,
        middlewareHelper: this.middlewareHelper,
        managers: this.managers,
        slider: this.slider
      };
      const managers: EditContactManagers = {
        usersManager: this.managers.appUsersManager,
        privacyManager: this.managers.appPrivacyManager,
        profileManager: this.managers.appProfileManager,
        notificationsManager: this.managers.appNotificationsManager,
        messagesManager: this.managers.appMessagesManager
      };

      return {tab, payload: peerId, managers};
    }
  });

export const AppEditTopicTab =
  scaffoldVueTab<{peerId: PeerId, threadId?: number}>({
    title: (p) => p.threadId ? 'ForumTopic.Title.Edit' : 'NewTopic',
    getComponentModule: () => import('../vueTabs/EditTopicTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container
        },
        payload,
        managers: {
          messagesManager: this.managers.appMessagesManager,
          dialogsStorage: this.managers.dialogsStorage
        },
        navigation: {
          openTopic: (peerId: PeerId, threadId: number) => import('@lib/appImManager').then(({default: appImManager}) =>
            appImManager.setInnerPeer({peerId, threadId}))
        }
      };
    }
  });

export const AppStickersTab =
  scaffoldVueTab({
    title: 'StickersName',
    getComponentModule: () => import('../vueTabs/StickersTab.vue'),
    getComponentProps: function() {
      return {
        tab: {
          container: this.container,
          title: this.title,
          listenerSetter: this.listenerSetter,
          scrollable: this.scrollable
        },
        managers: {
          appStickersManager: this.managers.appStickersManager
        },
        navigation: {
          ensureSidebarOpen: () => import('@components/sidebarRight').then(({default: appSidebarRight}) => appSidebarRight.toggleSidebar(true)),
          sendDocument: (document: DocId, target: HTMLElement) => import('@lib/appImManager').then(({default: appImManager}) => appImManager.chat.input.sendMessageWithDocument({document, target})),
          closeSidebar: () => import('@components/sidebarRight').then(({default: appSidebarRight}) => appSidebarRight.onCloseBtnClick()),
          closeAfterSend: () => import('@helpers/mediaSizes').then(({default: mediaSizes}) => mediaSizes.isMobile)
        }
      };
    }
  });

export const AppChatDiscussionTab =
  scaffoldVueTabEventable<{chatId: ChatId, linkedChatId: ChatId}>({
    title: 'DiscussionController.Channel.Title',
    getComponentModule: () => import('../vueTabs/ChatDiscussionTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          title: this.title,
          container: this.container,
          content: this.content,
          middleware: this.middlewareHelper.get()
        },
        payload,
        managers: {
          appChatsManager: this.managers.appChatsManager,
          appProfileManager: this.managers.appProfileManager
        },
        navigation: {
          openPeer: async(peerId: PeerId) => {
            const {default: appImManager} = await import('@lib/appImManager');
            await appImManager.setInnerPeer({peerId});
          }
        },
        handleChannelsTooMuch: (getPromise: () => Promise<unknown>) => import('@components/popups/channelsTooMuch')
          .then(({handleChannelsTooMuch}) => handleChannelsTooMuch(getPromise as () => Promise<ChatId>)),
        createGroup: async({title, onCreated}: {title: string, onCreated: (chatId: ChatId) => MaybePromise<void>}) => {
          const subTab = this.slider.createTab(AppNewGroupTab);
          await subTab.open({
            peerIds: [],
            onCreate: onCreated,
            openAfter: false,
            title,
            asChannel: true
          });
        },
        removeFromHistory: () => this.slider.removeTabFromHistory(this)
      };
    }
  });

export const AppChatTypeTab =
  scaffoldVueTabEventable<{chatId: ChatId, chatFull: AppChatFull}>({
    title: 'ChannelType',
    getComponentModule: () => import('../vueTabs/ChatTypeTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: {
          header: this.header,
          close: () => this.close(),
          setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
            this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
          },
          container: this.container,
          content: this.content,
          title: this.title,
          scrollable: this.scrollable,
          listenerSetter: this.listenerSetter,
          middleware: this.middlewareHelper.get(),
          slider: this.slider,
          managers: this.managers
        },
        payload,
        managers: {
          appChatsManager: this.managers.appChatsManager,
          appProfileManager: this.managers.appProfileManager,
          appUsersManager: this.managers.appUsersManager
        }
      };
    }
  });

export const AppUserPermissionsTab =
  scaffoldVueTabEventable<UserPermissionsPayload>({
    title: (p) => 'communityId' in p ?
      'EditAdmin' :
      (p.addingBot && !p.addingBot.existingAdmin ?
        'AddBot' :
        (p.editingAdmin ? 'EditAdmin' : 'UserRestrictions')),
    getComponentModule: () => import('../vueTabs/UserPermissionsTab.vue'),
    getComponentProps: function(payload) {
      const tab: UserPermissionsTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        content: this.content,
        title: this.title,
        slider: this.slider,
        middleware: this.middlewareHelper.get(),
        listenerSetter: this.listenerSetter,
        managers: this.managers
      };
      const managers: UserPermissionsManagers = {
        appChatsManager: this.managers.appChatsManager,
        appCommunitiesManager: this.managers.appCommunitiesManager,
        appUsersManager: this.managers.appUsersManager,
        appPeersManager: this.managers.appPeersManager,
        appProfileManager: this.managers.appProfileManager,
        appMessagesManager: this.managers.appMessagesManager
      };

      return {tab, payload, managers, myId: rootScope.myId};
    }
  });

// Replaces the legacy AppUserPermissionsTab.openTab static.
export function openUserPermissionsTab(
  slider: SidebarSlider,
  chatId: ChatId,
  participant: ChatParticipant | ChannelParticipant,
  isAdmin?: boolean,
  options?: Pick<UserPermissionsChatPayload, 'initialAdminRights' | 'existingAdminRights' | 'addingBot'>
) {
  slider.createTab(AppUserPermissionsTab).open({
    participant,
    chatId,
    userId: getParticipantPeerId(participant).toUserId(),
    editingAdmin: isAdmin,
    ...options
  });
}

export function openCommunityUserPermissionsTab(
  slider: SidebarSlider,
  communityId: ChatId,
  participantId: PeerId,
  participant?: ChannelParticipant,
  onUpdated?: (participant?: ChannelParticipant) => MaybePromise<void>
) {
  slider.createTab(AppUserPermissionsTab).open({
    communityId,
    participantId,
    participant,
    editingAdmin: true,
    onUpdated
  });
}


type AppIncludedChatsTabPayload = {
  filter: MyDialogFilter,
  type: 'included' | 'excluded',
  onSetFilter: (filter: MyDialogFilter) => void
};

export const AppIncludedChatsTab =
  scaffoldVueTab<AppIncludedChatsTabPayload>({
    title: (p) => p.type === 'included' ? 'FilterAlwaysShow' : 'FilterNeverShow',
    getComponentModule: () => import('../vueTabs/IncludedChatsTab.vue'),
    getComponentProps: function(payload) {
      const tab: IncludedChatsTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        content: this.content,
        title: this.title,
        listenerSetter: this.listenerSetter,
        middleware: this.middlewareHelper.get(),
        managers: this.managers
      };

      return {
        tab,
        filter: payload.filter,
        type: payload.type,
        onSetFilter: payload.onSetFilter,
        getAppConfig: () => this.managers.apiManager.getAppConfig()
      };
    }
  });

type AppSharedFolderTabPayload = SharedFolderPayload;

export const AppSharedFolderTab =
  scaffoldVueTabEventable<AppSharedFolderTabPayload, {
    delete: () => void,
    edit: (chatlistInvite: ExportedChatlistInvite) => void
      }>({
        title: 'SharedFolder.Edit.Title',
        getComponentModule: () => import('../vueTabs/SharedFolderTab.vue'),
    getComponentProps: async function(payload) {
      const {createSharedFolderLegacyBridge} = await import('@components/vueTabs/sharedFolderBridge');
      const tab: SharedFolderTabBridge = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
              this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
            },
            container: this.container,
            content: this.content,
            title: this.title,
            listenerSetter: this.listenerSetter,
            middleware: this.middlewareHelper.get(),
            managers: this.managers,
            scrollable: this.scrollable
          };
          const managers: SharedFolderManagers = {
            appPeersManager: this.managers.appPeersManager,
            filtersStorage: this.managers.filtersStorage
          };

          return {
            tab,
            payload,
            managers,
            bridge: createSharedFolderLegacyBridge({tab, managers}),
            onDelete: () => this.eventListener.dispatchEvent('delete'),
            onEdit: (chatlistInvite: ExportedChatlistInvite) => this.eventListener.dispatchEvent('edit', chatlistInvite)
          };
        }
      });

export const AppGroupPermissionsTab = AppGroupPermissionsVueTab;

const getPrivacyAndSecurityInitArgs = (fromTab: SliderSuperTab) => ({
  appConfig: fromTab.managers.apiManager.getAppConfig(),
  globalPrivacy: fromTab.managers.appPrivacyManager.getGlobalPrivacySettings(),
  webAuthorizations: fromTab.managers.appSeamlessLoginManager.getWebAuthorizations()
});

type AppPrivacyAndSecurityTabPayload = PrivacyAndSecurityTabPayload;

export const AppPrivacyAndSecurityTab =
  scaffoldVueTabEventable<AppPrivacyAndSecurityTabPayload>({
    title: 'PrivacySettings',
    getComponentModule: () => import('../vueTabs/PrivacyAndSecurityTab.vue'),
    getComponentProps: async function(payload) {
      const {createPrivacyAndSecurityLegacyBridge} = await import('@components/vueTabs/privacyAndSecurityBridge');
      const tab: PrivacyAndSecurityTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        slider: this.slider,
        ...createPrivacyAndSecurityLegacyBridge({
          tab: this,
          managers: {passwordManager: this.managers.passwordManager}
        })
      };
      const managers: PrivacyAndSecurityManagers = {
        appUsersManager: this.managers.appUsersManager,
        appSeamlessLoginManager: this.managers.appSeamlessLoginManager,
        appAccountManager: this.managers.appAccountManager,
        passwordManager: this.managers.passwordManager,
        appStateManager: this.managers.appStateManager,
        appPrivacyManager: this.managers.appPrivacyManager,
        appPaymentsManager: this.managers.appPaymentsManager,
        appDraftsManager: this.managers.appDraftsManager
      };

      return {tab, payload, managers, eventSource: rootScope};
    }
  });

// Preload (appConfig / globalPrivacy / webAuthorizations) read off the constructor
// by settings.tsx's makeSubTabConfig, matching the old static getInitArgs.
(AppPrivacyAndSecurityTab as any).getInitArgs = getPrivacyAndSecurityInitArgs;


type AppEditChatInviteLinkTabPayload = EditChatInviteLinkPayload;

export const AppEditChatInviteLinkTab =
  scaffoldVueTabEventable<AppEditChatInviteLinkTabPayload, {
    finish: (chatInvite: ChatInvite) => void
  }>({
    title: (p) => p.invite ? 'InviteLinks.Edit' : 'NewLink',
    getComponentModule: () => import('../vueTabs/EditChatInviteLinkTab.vue'),
    getComponentProps: async function(payload) {
      const appConfig = await this.managers.apiManager.getAppConfig();
      const tab: EditChatInviteLinkTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        content: this.content,
        managers: this.managers
      };
      const managers: EditChatInviteLinkManagers = {
        appChatsManager: this.managers.appChatsManager,
        appChatInvitesManager: this.managers.appChatInvitesManager
      };

      return {
        tab,
        payload,
        managers,
        config: {
          starsSubscriptionAmountMax: appConfig.stars_subscription_amount_max,
          starsUsdSellRateX1000: appConfig.stars_usd_sell_rate_x1000
        },
        onFinish: (chatInvite: ChatInvite) => this.eventListener.dispatchEvent('finish', chatInvite)
      };
    }
  });


type AppChatInviteLinkTabPayload = {
  chatId: ChatId,
  chatInvite: ChatInvite,
  menuButtons: ButtonMenuItemOptionsVerifiable[],
  actions: ChatInviteActions,
  onUpdate?: (chatInvite: ChatInvite) => void
};

export const AppChatInviteLinkTab =
  scaffoldVueTabEventable<AppChatInviteLinkTabPayload>({
    title: 'InviteLink',
    getComponentModule: () => import('../vueTabs/ChatInviteLinkTab.vue'),
    getComponentProps: function(payload) {
      const tab: ChatInviteLinkTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        title: this.title,
        managers: this.managers
      };
      const managers: ChatInviteLinkManagers = {
        appChatsManager: this.managers.appChatsManager,
        appChatInvitesManager: this.managers.appChatInvitesManager
      };

      return {
        tab,
        payload,
        managers,
        navigation: {
          openEditor: (invite: ChatInvite) => {
            const editor = this.slider.createTab(AppEditChatInviteLinkTab);
            return editor.open({chatId: payload.chatId, invite});
          },
          openPeer: async(peerId: PeerId) => {
            const {default: appImManager} = await import('@lib/appImManager');
            await appImManager.setInnerPeer({peerId});
          }
        } satisfies ChatInviteLinkNavigation
      };
    }
  });


type AppChatInviteLinksTabPayload = ChatInviteLinksPayload;

function openChatInviteEditor(slider: SidebarSlider, chatId: ChatId, invite?: ChatInvite) {
  const editor = slider.createTab(AppEditChatInviteLinkTab);
  return editor.open({chatId, invite});
}

function openChatInviteDetail(slider: SidebarSlider, chatId: ChatId, chatInvite: ChatInvite) {
  const detail = slider.createTab(AppChatInviteLinkTab);
  const actions: ChatInviteActions = {
    editLink: () => {
      void openChatInviteEditor(slider, chatId, chatInvite);
    },
    revokeLink: () => {
      void rootScope.managers.appChatInvitesManager.editExportedChatInvite({
        chatId,
        link: chatInvite.link,
        revoked: true
      });
    },
    deleteLink: () => {
      void rootScope.managers.appChatInvitesManager.deleteExportedChatInvite(chatId, chatInvite.link);
    }
  };

  return detail.open({
    chatId,
    chatInvite,
    menuButtons: [],
    actions
  });
}

// getInitArgs is read directly (typed) by editChat's navigationTab, so expose it
// on the constructor via Object.assign rather than an untyped property poke.
export const AppChatInviteLinksTab = Object.assign(
  scaffoldVueTabEventable<AppChatInviteLinksTabPayload>({
    title: 'InviteLinks',
    getComponentModule: () => import('../vueTabs/ChatInviteLinksTab.vue'),
    getComponentProps: function(payload) {
      const tab: ChatInviteLinksTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        content: this.content,
        managers: this.managers,
        scrollable: {container: this.scrollable.container}
      };
      const managers: ChatInviteLinksManagers = {
        appChatsManager: this.managers.appChatsManager,
        appProfileManager: this.managers.appProfileManager,
        appChatInvitesManager: this.managers.appChatInvitesManager
      };

      return {
        tab,
        payload,
        managers,
        navigation: {
          openInvite: (invite: ChatInvite) => openChatInviteDetail(this.slider, payload.chatId, invite),
          openEditor: (invite: ChatInvite) => openChatInviteEditor(this.slider, payload.chatId, invite),
          createInvite: () => openChatInviteEditor(this.slider, payload.chatId),
          openAdmin: (adminId: UserId) => {
            const constructor = this.constructor as unknown as SliderSuperTabConstructable;
            return this.slider.createTab(constructor).open({
              chatId: payload.chatId,
              adminId,
              p: getChatInviteLinksInitArgs(payload.chatId, adminId)
            });
          }
        } satisfies ChatInviteLinksNavigation
      };
    }
  }),
  {getInitArgs: getChatInviteLinksInitArgs}
);


type AppEditChatTabPayload = EditChatPayload;

export const AppEditChatTab =
  scaffoldVueTab<AppEditChatTabPayload>({
    title: 'Edit',
    getComponentModule: () => import('../vueTabs/EditChatTab.vue'),
    getComponentProps: function(payload) {
      const tab: EditChatTabBridge = {
        header: this.header,
        close: () => this.close(),
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard as typeof this.isConfirmationNeededOnClose;
        },
        container: this.container,
        content: this.content,
        slider: this.slider,
        managers: this.managers
      };
      const managers: EditChatManagers = {
        appChatsManager: this.managers.appChatsManager,
        appProfileManager: this.managers.appProfileManager
      };
      const navigation: EditChatNavigation = {
        openInviteLinks: (chatId) => this.slider.createTab(AppChatInviteLinksTab).open({
          chatId,
          p: getChatInviteLinksInitArgs(chatId)
        }),
        openChatType: (chatId, chatFull) => this.slider.createTab(AppChatTypeTab).open({chatId, chatFull}),
        openAdministrators: (chatId) => this.slider.createTab(AppChatAdministratorsTab).open({chatId}),
        openMembers: (chatId) => this.slider.createTab(AppChatMembersTab).open(chatId),
        openRemovedUsers: (chatId) => this.slider.createTab(AppRemovedUsersTab).open({chatId}),
        openRequests: (chatId) => this.slider.createTab(AppChatRequestsTab).open(chatId),
        openReactions: (chatId) => this.slider.createTab(AppChatReactionsTab).open({chatId})
      };

      return {
        tab,
        payload,
        managers,
        navigation,
        onDelete: async() => {
          const {default: PopupDeleteDialog} = await import('@components/popups/deleteDialog');
          PopupElement.createPopup(PopupDeleteDialog, payload.chatId.toPeerId(true), undefined, (promise) => {
            promise.then(() => this.close(), () => {});
          });
        }
      };
    }
  });


function createCommunityManagementTabBridge(tab: SliderSuperTab): CommunityManagementTabBridge {
  return {
    header: tab.header,
    close: () => tab.close(),
    setConfirmationGuard: (guard) => {
      tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
    },
    container: tab.container,
    content: tab.content,
    title: tab.title,
    scrollable: tab.scrollable,
    middleware: tab.middlewareHelper.get(),
    slider: tab.slider,
    managers: tab.managers
  };
}

function createCommunityManagementManagers(tab: SliderSuperTab): CommunityManagementManagers {
  return {
    appCommunitiesManager: tab.managers.appCommunitiesManager,
    appChatsManager: tab.managers.appChatsManager,
    appProfileManager: tab.managers.appProfileManager
  };
}

function createCommunityManagementNavigation(tab: SliderSuperTab): CommunityNavigation {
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
      return !!targetTab && await tab.slider.closeTabsUntilTab(targetTab);
    },
    openAdministrators: (communityId) => tab.slider.createTab(AppChatAdministratorsTab).open({communityId}),
    openRemovedUsers: (communityId) => tab.slider.createTab(AppRemovedUsersTab).open({communityId}),
    openPendingRequests: (communityId) => tab.slider.createTab(AppCommunityPendingRequestsTab).open({communityId}),
    openLinkedChat: async(options) => {
      const {default: openCommunityLinkedChat} = await import('@components/communities/openCommunityLinkedChat');
      await openCommunityLinkedChat({
        ...options,
        managers: tab.managers
      });
    },
    removeLinkedChat: async(options) => {
      const {default: removeChatFromCommunity} = await import('@components/communities/removeChatFromCommunity');
      return await removeChatFromCommunity({
        ...options,
        managers: tab.managers
      });
    },
    sliceToEditChat: async(editCommunityTab) => {
      if(tab.slider.getTab(AppEditChatTab)) {
        tab.slider.sliceTabsUntilTab(AppEditChatTab, editCommunityTab as SliderSuperTab);
      }
    }
  };
}

async function createCommunityManagementProps(tab: SliderSuperTab) {
  const {createCommunityManagementBridgeForTab} = await import('@components/vueTabs/communityManagementBridge');
  const bridgeTab = createCommunityManagementTabBridge(tab);
  return {
    tab: bridgeTab,
    managers: createCommunityManagementManagers(tab),
    bridge: createCommunityManagementBridgeForTab(bridgeTab),
    navigation: createCommunityManagementNavigation(tab)
  };
}

type AppAddGroupToCommunityTabPayload = {
  peerId: PeerId
};

export const AppAddGroupToCommunityTab =
  scaffoldVueTab<AppAddGroupToCommunityTabPayload>({
    title: 'Community.AddGroup',
    getComponentModule: () => import('../vueTabs/AddGroupToCommunityTab.vue'),
    getComponentProps: async function(payload) {
      return {
        ...(await createCommunityManagementProps(this)),
        payload,
        peer: apiManagerProxy.getPeer(payload.peerId)
      };
    }
  });


type AppCreateCommunityTabPayload = {
  peerId: PeerId
};

export const AppCreateCommunityTab =
  scaffoldVueTab<AppCreateCommunityTabPayload>({
    title: 'Community.Create',
    getComponentModule: () => import('../vueTabs/CreateCommunityTab.vue'),
    getComponentProps: async function(payload) {
      return {
        ...(await createCommunityManagementProps(this)),
        payload
      };
    }
  });


export type CommunityChatVisibility = 'visible' | 'hidden';
export type CommunityChatSettingsMode = 'settings' | 'add';

type AppCommunityChatSettingsTabPayload = {
  communityId?: ChatId,
  peerId: PeerId,
  mode?: CommunityChatSettingsMode,
  initialVisibility?: CommunityChatVisibility,
  onSave?: (visibility: CommunityChatVisibility) => MaybePromise<void>,
  returnToEditChat?: boolean,
  returnToEditCommunity?: boolean
};

export const AppCommunityChatSettingsTab =
  scaffoldVueTab<AppCommunityChatSettingsTabPayload>({
    title: (payload) => payload.mode === 'add' ?
      'Community.AddChat' :
      'Community.ChatSettings',
    getComponentModule: () => import('../vueTabs/CommunityChatSettingsTab.vue'),
    getComponentProps: async function(payload) {
      return {
        ...(await createCommunityManagementProps(this)),
        payload,
        peer: apiManagerProxy.getPeer(payload.peerId)
      };
    }
  });


type AppEditCommunityTabPayload = {
  communityId: ChatId
};

export const AppEditCommunityTab =
  scaffoldVueTab<AppEditCommunityTabPayload>({
    title: 'Community.Edit',
    getComponentModule: () => import('../vueTabs/EditCommunityTab.vue'),
    getComponentProps: async function(payload) {
      return {
        ...(await createCommunityManagementProps(this)),
        payload
      };
    }
  });


type AppAddChatToCommunityTabPayload = {
  communityId: ChatId
};

export const AppAddChatToCommunityTab =
  scaffoldVueTab<AppAddChatToCommunityTabPayload>({
    title: 'Community.AddChat',
    getComponentModule: () => import('../vueTabs/AddChatToCommunityTab.vue'),
    getComponentProps: async function(payload) {
      return {
        ...(await createCommunityManagementProps(this)),
        payload
      };
    }
  });


type AppCommunityPendingRequestsTabPayload = {
  communityId: ChatId
};

export const AppCommunityPendingRequestsTab =
  scaffoldVueTab<AppCommunityPendingRequestsTabPayload>({
    title: 'Community.PendingRequests',
    getComponentModule: () => import('../vueTabs/CommunityPendingRequestsTab.vue'),
    getComponentProps: async function(payload) {
      return {
        ...(await createCommunityManagementProps(this)),
        payload
      };
    }
  });


function createChatFoldersTabBridge(tab: SliderSuperTab): ChatFoldersTabBridge {
  const managers: ChatFoldersManagers = {
    filtersStorage: tab.managers.filtersStorage,
    dialogsStorage: tab.managers.dialogsStorage,
    appPeersManager: tab.managers.appPeersManager,
    apiManager: tab.managers.apiManager
  };

  return {
    header: tab.header,
    close: () => tab.close(),
    setConfirmationGuard: (guard) => {
      tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
    },
    container: tab.container,
    middleware: tab.middlewareHelper.get(),
    listenerSetter: tab.listenerSetter,
    managers,
    scrollable: tab.scrollable
  };
}

function createChatFoldersNavigation(tab: SliderSuperTab): ChatFoldersNavigation {
  return {
    openEditFolder: (filter) => tab.slider.createTab(AppEditFolderTab).open({
      ...getEditFolderInitArgs(),
      initFilter: filter
    })
  };
}

async function createChatFoldersSettings(tab: SliderSuperTab): Promise<ChatFoldersSettings> {
  const state = await tab.managers.appStateManager.getState();
  return {
    tabsInSidebar: !!state.settings.tabsInSidebar,
    setTabsInSidebar: async(value) => {
      const [, setHasFoldersSidebar] = useHasFoldersSidebar();
      setHasFoldersSidebar(value);
      await tab.managers.appStateManager.setByKey('settings.tabsInSidebar', value);
      const [{default: appImManager}, {default: appSidebarLeft}] = await Promise.all([
        import('@lib/appImManager'),
        import('@components/sidebarLeft')
      ]);
      appImManager.adjustChatPatternBackground();
      if(!value) appSidebarLeft.showCtrlFTip();
    }
  };
}

function createEditFolderTabBridge(tab: SliderSuperTab): EditFolderTabBridge {
  const managers: EditFolderManagers = {
    filtersStorage: {
      reloadMissingPeerIds: (filterId, type) => tab.managers.filtersStorage.reloadMissingPeerIds(filterId, type),
      getExportedInvites: (filterId) => tab.managers.filtersStorage.getExportedInvites(filterId),
      createDialogFilter: async(filter) => await tab.managers.filtersStorage.createDialogFilter(filter) as MyDialogFilter,
      updateDialogFilter: async(filter) => await tab.managers.filtersStorage.updateDialogFilter(filter) as MyDialogFilter,
      exportChatlistInvite: async(filter) => {
        const exported = await tab.managers.filtersStorage.exportChatlistInvite(filter);
        return {
          filter: exported.filter as MyDialogFilter,
          invite: exported.invite
        };
      },
      deleteExportedInvite: (filterId, slug) => tab.managers.filtersStorage.deleteExportedInvite(filterId, slug)
    },
    apiManager: tab.managers.apiManager
  };

  return {
    header: tab.header,
    close: () => tab.close(),
    setConfirmationGuard: (guard) => {
      tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
    },
    container: tab.container,
    title: tab.title,
    middleware: tab.middlewareHelper.get(),
    listenerSetter: tab.listenerSetter,
    managers
  };
}

function createEditFolderNavigation(tab: SliderSuperTab): EditFolderNavigation {
  return {
    openIncludedChats: (filter, type, onSetFilter) => tab.slider.createTab(AppIncludedChatsTab).open({
      filter,
      type,
      onSetFilter: (nextFilter) => onSetFilter(nextFilter as import('@components/vueTabs/includedChatsModel').IncludedChatsFilter)
    }),
    openSharedFolder: (filter, invite) => tab.slider.createTab(AppSharedFolderTab).open({
      filter,
      chatlistInvite: invite
    })
  };
}

function createMyStoriesTabBridge(tab: SliderSuperTab): MyStoriesTabBridge {
  return {
    header: tab.header,
    close: () => tab.close(),
    setConfirmationGuard: (guard) => {
      tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
    },
    container: tab.container,
    middleware: tab.middlewareHelper.get(),
    listenerSetter: tab.listenerSetter,
    scrollable: tab.scrollable
  };
}

function createMyStoriesNavigation(tab: SliderSuperTab): MyStoriesNavigation {
  return {
    openArchive: (payload) => tab.slider.createTab(AppMyStoriesTab).open({
      ...getMyStoriesInitArgs(),
      ...payload,
      isArchive: true
    }),
    getArchiveCaption: async(chatId) => {
      return await tab.managers.appChatsManager.isBroadcast(chatId) ?
        'ProfileStoriesArchiveChannelHint' :
        'ProfileStoriesArchiveGroupHint';
    }
  };
}

function createMyStoriesAnimationBridge(tab: SliderSuperTab) {
  return {
    ...createMyStoriesLegacyBridge({slider: tab.slider}),
    loadAnimation: (container: HTMLElement, payload: MyStoriesPayload) => mountLegacyAnimation({
      animationData: payload.animationData,
      container,
      isDisposed: () => false,
      loop: false,
      autoplay: false,
      width: 100,
      height: 100
    })
  };
}

function createArchivedTabBridge(tab: SliderSuperTab): ArchivedTabBridge {
  return {
    header: tab.header,
    close: () => tab.close(),
    setConfirmationGuard: (guard) => {
      tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
    },
    container: tab.container,
    content: tab.content,
    title: tab.title,
    listenerSetter: tab.listenerSetter,
    scrollable: tab.scrollable
  };
}

function getChatFoldersInitArgs(): ChatFoldersPayload {
  return {
    animationData: lottieLoader.loadAnimationFromURLManually('Folders_1'),
    filters: rootScope.managers.filtersStorage.getDialogFilters()
  };
}

// getInitArgs is read both via makeSubTabConfig (any-cast) and directly (typed)
// by foldersSidebarContent, so expose it on the constructor via Object.assign.
export const AppChatFoldersTab = Object.assign(
  scaffoldVueTab<ChatFoldersPayload>({
    title: 'ChatList.Filter.List.Title',
    getComponentModule: () => import('../vueTabs/ChatFoldersTab.vue'),
    getComponentProps: async function(payload) {
      return {
        tab: createChatFoldersTabBridge(this),
        payload,
        navigation: createChatFoldersNavigation(this),
        settings: await createChatFoldersSettings(this)
      };
    }
  }),
  {getInitArgs: getChatFoldersInitArgs}
);

// getInitArgs (preload) + deleteFolder (called from createFolderContextMenu and
// chatFolders via the hot-reload guard) are exposed on the constructor.
export const AppEditFolderTab = Object.assign(
  scaffoldVueTab<EditFolderPayload>({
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
  }),
  {
    getInitArgs: getEditFolderInitArgs,
    deleteFolder: deleteEditFolder
  }
);


function getMyStoriesInitArgs() {
  return {
    animationData: lottieLoader.loadAnimationFromURLManually('UtyanStories')
  };
}

export const AppMyStoriesTab = Object.assign(
  scaffoldVueTab<MyStoriesPayload>({
    title: (p) => p.isArchive ? 'MyStories.Archive' : 'MyStories.Title',
    getComponentModule: () => import('../vueTabs/MyStoriesTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: createMyStoriesTabBridge(this),
        payload,
        bridge: createMyStoriesAnimationBridge(this),
        navigation: createMyStoriesNavigation(this)
      };
    }
  }),
  {getInitArgs: getMyStoriesInitArgs}
);

export const AppArchivedTab = scaffoldVueTab<ArchivedPayload | undefined>({
    title: 'ArchivedChats',
    getComponentModule: () => import('../vueTabs/ArchivedTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: createArchivedTabBridge(this),
        payload: payload || {},
        bridge: createArchivedLegacyBridge()
      };
    }
  });


// ── 2FA wizard ──────────────────────────────────────────────────────────────

function createTwoFactorTabBridge(tab: SliderSuperTab): TwoFactorTabBridge {
  return {
    header: tab.header,
    container: tab.container,
    close: () => tab.close(),
    setConfirmationGuard: (guard) => {
      tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
    }
  };
}

function createTwoFactorManagers(tab: SliderSuperTab): TwoFactorManagers {
  return {passwordManager: tab.managers.passwordManager};
}

function createTwoFactorNavigation(tab: SliderSuperTab): TwoFactorNavigation {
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
      if(current instanceof SliderSuperTab) tab.slider.removeTabFromHistory(current);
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

export const AppTwoStepVerificationSetTab =
  scaffoldVueTab<TwoFactorSetPayload>({
    title: (p) => p.messageFor === 'password' ? 'TwoStepVerificationPasswordSet' : 'TwoStepVerificationEmailSet',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationSetTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: createTwoFactorTabBridge(this),
        payload,
        navigation: createTwoFactorNavigation(this)
      };
    }
  });


export const AppTwoStepVerificationTab =
  scaffoldVueTab<TwoFactorMainPayload>({
    title: 'TwoStepVerificationTitle',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: createTwoFactorTabBridge(this),
        payload,
        managers: createTwoFactorManagers(this),
        navigation: createTwoFactorNavigation(this)
      };
    }
  });


export const AppTwoStepVerificationEnterPasswordTab =
  scaffoldVueTab<TwoFactorEnterPasswordPayload>({
    title: (p) => (!p.state.pFlags.has_password || p.plainPassword) ? 'PleaseEnterFirstPassword' : 'PleaseEnterCurrentPassword',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationEnterPasswordTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: createTwoFactorTabBridge(this),
        payload,
        managers: createTwoFactorManagers(this),
        navigation: createTwoFactorNavigation(this)
      };
    }
  });


export const AppTwoStepVerificationReEnterPasswordTab =
  scaffoldVueTab<TwoFactorReEnterPasswordPayload>({
    title: 'PleaseReEnterPassword',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationReEnterPasswordTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: createTwoFactorTabBridge(this),
        payload,
        managers: createTwoFactorManagers(this),
        navigation: createTwoFactorNavigation(this)
      };
    }
  });


export const AppTwoStepVerificationHintTab =
  scaffoldVueTab<TwoFactorHintPayload>({
    title: 'TwoStepAuth.SetupHintTitle',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationHintTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: createTwoFactorTabBridge(this),
        payload,
        navigation: createTwoFactorNavigation(this)
      };
    }
  });


export const AppTwoStepVerificationEmailTab =
  scaffoldVueTab<TwoFactorEmailPayload>({
    title: 'RecoveryEmailTitle',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationEmailTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: createTwoFactorTabBridge(this),
        payload,
        managers: createTwoFactorManagers(this),
        navigation: createTwoFactorNavigation(this)
      };
    }
  });


export const AppTwoStepVerificationEmailConfirmationTab =
  scaffoldVueTab<TwoFactorEmailConfirmationPayload>({
    title: 'TwoStepAuth.RecoveryTitle',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationEmailConfirmationTab.vue'),
    getComponentProps: function(payload) {
      return {
        tab: createTwoFactorTabBridge(this),
        payload,
        managers: createTwoFactorManagers(this),
        navigation: createTwoFactorNavigation(this)
      };
    }
  });


type AppPrivateSearchTabPayload = PrivateSearchTabPayload;

export const AppPrivateSearchTab =
  scaffoldVueTab<AppPrivateSearchTabPayload>({
    title: 'Search',
    getComponentModule: () => import('../vueTabs/PrivateSearchTab.vue'),
    getComponentProps: function(payload) {
      return {tab: this, payload};
    }
  });


export type {AppAddMembersExtraCategory, AppAddMembersPeerLoader} from '@components/vueTabs/addMembersModel';

type AppAddMembersTabPayload = AddMembersTabPayload;

export const AppAddMembersTab =
  scaffoldVueTab<AppAddMembersTabPayload>({
    title: 'GroupAddMembers',
    getComponentModule: () => import('../vueTabs/AddMembersTab.vue'),
    getComponentProps: function(payload) {
      return {tab: this, payload};
    }
  });
(AppAddMembersTab as any).noSame = true;
const _origAddMembersInit = (AppAddMembersTab.prototype as any).init;
(AppAddMembersTab.prototype as any).init = function(payload: AppAddMembersTabPayload, overrideTitle?: LangPackKey) {
  return _origAddMembersInit.call(this, payload, overrideTitle || payload.title);
};
