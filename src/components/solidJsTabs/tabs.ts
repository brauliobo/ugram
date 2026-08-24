import {CancellablePromise} from '@helpers/cancellablePromise';
import {AccountPasskeys, AccountPassword, Authorization, ChannelParticipant, Chat, ChatAdminRights, ChatParticipant, ConnectedBot, DialogFilter, ExportedChatlistInvite, GlobalPrivacySettings, Passkey, WebAuthorization} from '@layer';
import type SidebarSlider from '@components/slider';
import type {SliderSuperTab} from '@components/slider';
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
import {scaffoldSolidJSTab, scaffoldSolidJSTabEventable} from '@components/solidJsTabs/scaffoldSolidJSTab';
import {scaffoldVueTab, type VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import {scaffoldVueTabEventable, type VueTabEventableInstance} from '@components/vueTabs/scaffoldVueTabEventable';
import {SuperTabProvider} from '@components/solidJsTabs/superTabProvider';
import rootScope from '@lib/rootScope';
import type {EditProfileTabPayload} from '@components/sidebarLeft/tabs/editProfile';
import {ButtonMenuItemOptionsVerifiable} from '@components/buttonMenu';
import {ChatInvite, ChatInviteActions, getChatInviteLinksInitArgs} from '@components/sidebarRight/tabs/chatInviteLinkShared';
import lottieLoader from '@lib/lottie/lottieLoader';
import {deleteFolder as deleteEditFolder, getEditFolderInitArgs} from '@components/sidebarLeft/tabs/editFolderShared';
import type {
  FilterPeerTypeByFunc,
  SelectSearchPeerType
} from '@components/appSelectPeers';
import type {IsPeerType} from '@appManagers/appPeersManager';
import type {AppChatFull} from '@appManagers/appProfileManager';
import type {SettingsNavigationActions, SettingsOverviewTabBridge} from '@components/vueTabs/settingsModel';
import type {PrivacyExceptionPickerOptions} from '@components/privacySectionModel';
import type {PrivacyLeafTabId, PrivacyTabBridge} from '@components/vueTabs/privacyTabsModel';
import type {GlobalPrivacyTabBridge} from '@components/vueTabs/privacyGlobalSettingsController';
import type {ChatBackgroundTabBridge} from '@components/vueTabs/chatBackgroundModel';
import type {PasscodeEnterPasswordPayload, PasskeyTabPayload, PasscodeLockTabBridge} from '@components/vueTabs/passcodeLockModel';
import {createPasscodeActionsBridge} from '@components/vueTabs/passcodeActionsBridge';
import {setQuizHint} from '@components/quizHint';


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
  scaffoldSolidJSTab<AppPrivacyMessagesTabPayload>({
    title: 'PrivacyMessages',
    getComponentModule: () => import('../sidebarLeft/tabs/privacy/messages/tab')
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
  scaffoldSolidJSTab<EditProfileTabPayload>({
    title: 'EditAccount.Title',
    getComponentModule: () => import('../sidebarLeft/tabs/editProfile')
  });
(AppEditProfileTab as any).noSame = true;


type AppChatAutomationTabPayload = {
  connectedBot?: ConnectedBot.connectedBot
};

export const AppChatAutomationTab =
  scaffoldSolidJSTab<AppChatAutomationTabPayload>({
    title: 'ChatAutomation.Title',
    getComponentModule: () => import('../sidebarLeft/tabs/chatAutomation')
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


type AppAdminRecentActionsTabPayload = {
  channelId: ChatId;
  isBroadcast: boolean;
};

export const AppAdminRecentActionsTab =
  scaffoldSolidJSTab<AppAdminRecentActionsTabPayload>({
    title: 'RecentActions',
    getComponentModule: () => import('../sidebarRight/tabs/adminRecentActions')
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
  scaffoldSolidJSTab<AppMessagesAutoDeleteTabPayload>({
    title: 'AutoDeleteMessages',
    getComponentModule: () => import('../sidebarLeft/tabs/autoDeleteMessages')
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
  scaffoldSolidJSTab<AppNewChannelTabPayload>({
    title: 'NewChannel',
    getComponentModule: () => import('../sidebarLeft/tabs/newChannel')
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
  scaffoldSolidJSTab<AppNewGroupTabPayload>({
    title: 'NewGroup',
    getComponentModule: () => import('../sidebarLeft/tabs/newGroup')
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
  scaffoldSolidJSTabEventable({
    title: 'PrivacyProfilePhoto',
    getComponentModule: () => import('../sidebarLeft/tabs/privacy/profilePhoto')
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
  scaffoldSolidJSTabEventable<AppConnectedBotSessionTabPayload>({
    title: 'ChatAutomation.Session',
    getComponentModule: () => import('../sidebarLeft/tabs/connectedBotSession')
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
  scaffoldSolidJSTabEventable<AppRemovedUsersTabPayload>({
    title: 'ChannelBlacklist',
    getComponentModule: () => import('../sidebarRight/tabs/removedUsers')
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
          openPeer: (peerId: PeerId) => import('@lib/appImManager').then(({default: appImManager}) =>
            appImManager.setInnerPeer({peerId}))
        }
      };
    }
  });

export const AppChatReactionsTab =
  scaffoldSolidJSTabEventable<{chatId: ChatId}>({
    title: 'Reactions',
    getComponentModule: () => import('../sidebarRight/tabs/chatReactions')
  });

export const AppChatMembersTab =
  scaffoldSolidJSTabEventable<ChatId>({
    title: 'GroupMembers',
    getComponentModule: () => import('../sidebarRight/tabs/chatMembers')
  });

type AppGroupStickersTabPayload = {
  chatId: ChatId,
  isEmoji?: boolean
};

export const AppGroupStickersTab =
  scaffoldSolidJSTab<AppGroupStickersTabPayload>({
    title: ({isEmoji}) => isEmoji ? 'GroupEmojiPack' : 'GroupStickers',
    getComponentModule: () => import('../sidebarRight/tabs/groupStickers')
  });

type AppChatAdministratorsTabPayload =
  | {chatId: ChatId}
  | {communityId: ChatId};

export const AppChatAdministratorsTab =
  scaffoldSolidJSTabEventable<AppChatAdministratorsTabPayload>({
    title: 'PeerInfo.Administrators',
    getComponentModule: () => import('../sidebarRight/tabs/chatAdministrators')
  });

export const AppEditBotTab =
  scaffoldSolidJSTab<PeerId>({
    title: 'EditBot.Title',
    getComponentModule: () => import('../sidebarRight/tabs/editBot')
  });

export const AppEditContactTab =
  scaffoldSolidJSTab<PeerId>({
    title: 'Edit',
    getComponentModule: () => import('../sidebarRight/tabs/editContact')
  });

export const AppEditTopicTab =
  scaffoldSolidJSTab<{peerId: PeerId, threadId?: number}>({
    title: (p) => p.threadId ? 'ForumTopic.Title.Edit' : 'NewTopic',
    getComponentModule: () => import('../sidebarRight/tabs/editTopic')
  });

export const AppStickersTab =
  scaffoldSolidJSTab({
    title: 'StickersName',
    getComponentModule: () => import('../sidebarRight/tabs/stickers')
  });

export const AppChatDiscussionTab =
  scaffoldSolidJSTabEventable<{chatId: ChatId, linkedChatId: ChatId}>({
    title: 'DiscussionController.Channel.Title',
    getComponentModule: () => import('../sidebarRight/tabs/chatDiscussion')
  });

export const AppChatTypeTab =
  scaffoldSolidJSTabEventable<{chatId: ChatId, chatFull: AppChatFull}>({
    title: 'ChannelType',
    getComponentModule: () => import('../sidebarRight/tabs/chatType')
  });

type AppUserPermissionsChatPayload = {
  participant: ChannelParticipant | ChatParticipant,
  chatId: ChatId,
  userId: UserId,
  editingAdmin?: boolean,
  initialAdminRights?: ChatAdminRights,
  existingAdminRights?: ChatAdminRights,
  addingBot?: {
    startParam?: string,
    sendStartAfterAdmin?: boolean,
    existingAdmin?: boolean
  }
};

type AppUserPermissionsCommunityPayload = {
  communityId: ChatId,
  participantId: PeerId,
  participant?: ChannelParticipant,
  editingAdmin: true,
  onUpdated?: (participant?: ChannelParticipant) => MaybePromise<void>
};

type AppUserPermissionsTabPayload =
  AppUserPermissionsChatPayload |
  AppUserPermissionsCommunityPayload;

export const AppUserPermissionsTab =
  scaffoldSolidJSTabEventable<AppUserPermissionsTabPayload>({
    title: (p) => 'communityId' in p ?
      'EditAdmin' :
      (p.addingBot && !p.addingBot.existingAdmin ?
        'AddBot' :
        (p.editingAdmin ? 'EditAdmin' : 'UserRestrictions')),
    getComponentModule: () => import('../sidebarRight/tabs/userPermissions')
  });

// Replaces the legacy AppUserPermissionsTab.openTab static.
export function openUserPermissionsTab(
  slider: SidebarSlider,
  chatId: ChatId,
  participant: ChatParticipant | ChannelParticipant,
  isAdmin?: boolean,
  options?: Pick<AppUserPermissionsChatPayload, 'initialAdminRights' | 'existingAdminRights' | 'addingBot'>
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
  scaffoldSolidJSTab<AppIncludedChatsTabPayload>({
    title: (p) => p.type === 'included' ? 'FilterAlwaysShow' : 'FilterNeverShow',
    getComponentModule: () => import('../sidebarLeft/tabs/includedChats')
  });

type AppSharedFolderTabPayload = {
  filter: DialogFilter.dialogFilterChatlist,
  chatlistInvite: ExportedChatlistInvite
};

export const AppSharedFolderTab =
  scaffoldSolidJSTabEventable<AppSharedFolderTabPayload, {
    delete: () => void,
    edit: (chatlistInvite: ExportedChatlistInvite) => void
      }>({
        title: 'SharedFolder.Edit.Title',
        getComponentModule: () => import('../sidebarLeft/tabs/sharedFolder'),
        onOpenAfterTimeout: function() {
          (this as any)._onOpenAfterTimeout?.();
        }
      });

type AppGroupPermissionsTabPayload = {
  chatId: ChatId
};

export const AppGroupPermissionsTab =
  scaffoldSolidJSTab<AppGroupPermissionsTabPayload>({
    title: 'ChannelPermissions',
    getComponentModule: () => import('../sidebarRight/tabs/groupPermissions/groupPermissions'),
    onOpenAfterTimeout: function() {
      this.scrollable.onScroll();
    }
  });

const getPrivacyAndSecurityInitArgs = (fromTab: SliderSuperTab) => ({
  appConfig: fromTab.managers.apiManager.getAppConfig(),
  globalPrivacy: fromTab.managers.appPrivacyManager.getGlobalPrivacySettings(),
  webAuthorizations: fromTab.managers.appSeamlessLoginManager.getWebAuthorizations()
});

type AppPrivacyAndSecurityTabPayload = ReturnType<typeof getPrivacyAndSecurityInitArgs>;

export const AppPrivacyAndSecurityTab =
  scaffoldSolidJSTabEventable<AppPrivacyAndSecurityTabPayload>({
    title: 'PrivacySettings',
    getComponentModule: () => import('../sidebarLeft/tabs/privacyAndSecurity')
  });

// Preload (appConfig / globalPrivacy / webAuthorizations) read off the constructor
// by settings.tsx's makeSubTabConfig, matching the old static getInitArgs.
(AppPrivacyAndSecurityTab as any).getInitArgs = getPrivacyAndSecurityInitArgs;


type AppEditChatInviteLinkTabPayload = {
  chatId: ChatId,
  invite?: ChatInvite
};

export const AppEditChatInviteLinkTab =
  scaffoldSolidJSTabEventable<AppEditChatInviteLinkTabPayload, {
    finish: (chatInvite: ChatInvite) => void
      }>({
        title: (p) => p.invite ? 'InviteLinks.Edit' : 'NewLink',
        getComponentModule: () => import('../sidebarRight/tabs/editChatInviteLink')
      });


type AppChatInviteLinkTabPayload = {
  chatId: ChatId,
  chatInvite: ChatInvite,
  menuButtons: ButtonMenuItemOptionsVerifiable[],
  actions: ChatInviteActions,
  onUpdate?: (chatInvite: ChatInvite) => void
};

export const AppChatInviteLinkTab =
  scaffoldSolidJSTabEventable<AppChatInviteLinkTabPayload>({
    title: 'InviteLink',
    getComponentModule: () => import('../sidebarRight/tabs/chatInviteLink')
  });


type AppChatInviteLinksTabPayload = {
  chatId: ChatId,
  adminId?: UserId,
  p?: ReturnType<typeof getChatInviteLinksInitArgs>
};

// getInitArgs is read directly (typed) by editChat's navigationTab, so expose it
// on the constructor via Object.assign rather than an untyped property poke.
export const AppChatInviteLinksTab = Object.assign(
  scaffoldSolidJSTabEventable<AppChatInviteLinksTabPayload>({
    title: 'InviteLinks',
    getComponentModule: () => import('../sidebarRight/tabs/chatInviteLinks')
  }),
  {getInitArgs: getChatInviteLinksInitArgs}
);


type AppEditChatTabPayload = {
  chatId: ChatId
};

export const AppEditChatTab =
  scaffoldSolidJSTab<AppEditChatTabPayload>({
    title: 'Edit',
    getComponentModule: () => import('../sidebarRight/tabs/editChat')
  });


type AppAddGroupToCommunityTabPayload = {
  peerId: PeerId
};

export const AppAddGroupToCommunityTab =
  scaffoldSolidJSTab<AppAddGroupToCommunityTabPayload>({
    title: 'Community.AddGroup',
    getComponentModule: () => import('../communities/addGroupToCommunity')
  });


type AppCreateCommunityTabPayload = {
  peerId: PeerId
};

export const AppCreateCommunityTab =
  scaffoldSolidJSTab<AppCreateCommunityTabPayload>({
    title: 'Community.Create',
    getComponentModule: () => import('../communities/createCommunity')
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
  scaffoldSolidJSTab<AppCommunityChatSettingsTabPayload>({
    title: (payload) => payload.mode === 'add' ?
      'Community.AddChat' :
      'Community.ChatSettings',
    getComponentModule: () => import('../communities/communityChatSettings')
  });


type AppEditCommunityTabPayload = {
  communityId: ChatId
};

export const AppEditCommunityTab =
  scaffoldSolidJSTab<AppEditCommunityTabPayload>({
    title: 'Community.Edit',
    getComponentModule: () => import('../communities/editCommunity')
  });


type AppAddChatToCommunityTabPayload = {
  communityId: ChatId
};

export const AppAddChatToCommunityTab =
  scaffoldSolidJSTab<AppAddChatToCommunityTabPayload>({
    title: 'Community.AddChat',
    getComponentModule: () => import('../communities/addChatToCommunity')
  });


type AppCommunityPendingRequestsTabPayload = {
  communityId: ChatId
};

export const AppCommunityPendingRequestsTab =
  scaffoldSolidJSTab<AppCommunityPendingRequestsTabPayload>({
    title: 'Community.PendingRequests',
    getComponentModule: () => import('../communities/communityPendingRequests')
  });


function getChatFoldersInitArgs() {
  return {
    animationData: lottieLoader.loadAnimationFromURLManually('Folders_1'),
    filters: rootScope.managers.filtersStorage.getDialogFilters()
  };
}

type AppChatFoldersTabPayload = ReturnType<typeof getChatFoldersInitArgs>;

// getInitArgs is read both via makeSubTabConfig (any-cast) and directly (typed)
// by foldersSidebarContent, so expose it on the constructor via Object.assign.
export const AppChatFoldersTab = Object.assign(
  scaffoldSolidJSTab<AppChatFoldersTabPayload>({
    title: 'ChatList.Filter.List.Title',
    getComponentModule: () => import('../sidebarLeft/tabs/chatFolders'),
    onOpenAfterTimeout: function() {
      (this as any)._onOpenAfterTimeout?.();
    }
  }),
  {getInitArgs: getChatFoldersInitArgs}
);


type AppEditFolderTabPayload = ReturnType<typeof getEditFolderInitArgs> & {
  initFilter?: MyDialogFilter
};

// getInitArgs (preload) + deleteFolder (called from createFolderContextMenu and
// chatFolders via the hot-reload guard) are exposed on the constructor.
export const AppEditFolderTab = Object.assign(
  scaffoldSolidJSTab<AppEditFolderTabPayload>({
    title: 'FilterHeaderEdit',
    getComponentModule: () => import('../sidebarLeft/tabs/editFolder'),
    onOpenAfterTimeout: function() {
      (this as any)._onOpenAfterTimeout?.();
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

type AppMyStoriesTabPayload = ReturnType<typeof getMyStoriesInitArgs> & {
  isArchive?: boolean,
  chatId?: ChatId,
  initialAlbumId?: number
};

export const AppMyStoriesTab = Object.assign(
  scaffoldSolidJSTab<AppMyStoriesTabPayload>({
    title: (p) => p.isArchive ? 'MyStories.Archive' : 'MyStories.Title',
    getComponentModule: () => import('../sidebarLeft/tabs/myStories')
  }),
  {getInitArgs: getMyStoriesInitArgs}
);


export const AppArchivedTab =
  scaffoldSolidJSTab({
    title: 'ArchivedChats',
    getComponentModule: () => import('../sidebarLeft/tabs/archivedTab'),
    onOpenAfterTimeout: function() {
      (this as any)._onOpenAfterTimeout?.();
    },
    onClose: function() {
      (this as any)._onClose?.();
    },
    onCloseAfterTimeout: function() {
      (this as any)._onCloseAfterTimeout?.();
    }
  });


// ── 2FA wizard ──────────────────────────────────────────────────────────────

type AppTwoStepVerificationSetTabPayload = {
  messageFor: 'password' | 'email'
};

export const AppTwoStepVerificationSetTab =
  scaffoldSolidJSTab<AppTwoStepVerificationSetTabPayload>({
    title: (p) => p.messageFor === 'password' ? 'TwoStepVerificationPasswordSet' : 'TwoStepVerificationEmailSet',
    getComponentModule: () => import('../sidebarLeft/tabs/2fa/passwordSet')
  });


type AppTwoStepVerificationTabPayload = {
  state: AccountPassword,
  plainPassword?: string
};

export const AppTwoStepVerificationTab =
  scaffoldSolidJSTab<AppTwoStepVerificationTabPayload>({
    title: 'TwoStepVerificationTitle',
    getComponentModule: () => import('../sidebarLeft/tabs/2fa/index')
  });


type AppTwoStepVerificationEnterPasswordTabPayload = {
  state: AccountPassword,
  plainPassword?: string,
  isFirst?: boolean
};

export const AppTwoStepVerificationEnterPasswordTab =
  scaffoldSolidJSTab<AppTwoStepVerificationEnterPasswordTabPayload>({
    title: (p) => (!p.state.pFlags.has_password || p.plainPassword) ? 'PleaseEnterFirstPassword' : 'PleaseEnterCurrentPassword',
    getComponentModule: () => import('../sidebarLeft/tabs/2fa/enterPassword'),
    onOpenAfterTimeout: function() {
      (this as any)._onOpenAfterTimeout?.();
    },
    onClose: function() {
      (this as any)._onClose?.();
    }
  });


type AppTwoStepVerificationReEnterPasswordTabPayload = {
  state: AccountPassword,
  plainPassword?: string,
  newPassword?: string
};

export const AppTwoStepVerificationReEnterPasswordTab =
  scaffoldSolidJSTab<AppTwoStepVerificationReEnterPasswordTabPayload>({
    title: 'PleaseReEnterPassword',
    getComponentModule: () => import('../sidebarLeft/tabs/2fa/reEnterPassword'),
    onOpenAfterTimeout: function() {
      (this as any)._onOpenAfterTimeout?.();
    }
  });


type AppTwoStepVerificationHintTabPayload = {
  state: AccountPassword,
  plainPassword?: string,
  newPassword?: string
};

export const AppTwoStepVerificationHintTab =
  scaffoldSolidJSTab<AppTwoStepVerificationHintTabPayload>({
    title: 'TwoStepAuth.SetupHintTitle',
    getComponentModule: () => import('../sidebarLeft/tabs/2fa/hint'),
    onOpenAfterTimeout: function() {
      (this as any)._onOpenAfterTimeout?.();
    }
  });


type AppTwoStepVerificationEmailTabPayload = {
  state: AccountPassword,
  plainPassword?: string,
  newPassword?: string,
  hint?: string,
  isFirst?: boolean,
  justSetPasssword?: boolean
};

export const AppTwoStepVerificationEmailTab =
  scaffoldSolidJSTab<AppTwoStepVerificationEmailTabPayload>({
    title: 'RecoveryEmailTitle',
    getComponentModule: () => import('../sidebarLeft/tabs/2fa/email'),
    onOpenAfterTimeout: function() {
      (this as any)._onOpenAfterTimeout?.();
    }
  });


type AppTwoStepVerificationEmailConfirmationTabPayload = {
  state: AccountPassword,
  email: FormatterArgument,
  length: number,
  isFirst?: boolean,
  forPasswordReset?: boolean,
  justSetPasssword?: boolean
};

export const AppTwoStepVerificationEmailConfirmationTab =
  scaffoldSolidJSTab<AppTwoStepVerificationEmailConfirmationTabPayload>({
    title: 'TwoStepAuth.RecoveryTitle',
    getComponentModule: () => import('../sidebarLeft/tabs/2fa/emailConfirmation'),
    onOpenAfterTimeout: function() {
      (this as any)._onOpenAfterTimeout?.();
    },
    onCloseAfterTimeout: function() {
      (this as any)._onCloseAfterTimeout?.();
    }
  });


type AppPrivateSearchTabPayload = {
  peerId: PeerId,
  threadId?: number,
  onDatePick?: (timestamp: number) => void,
  query?: string
};

export const AppPrivateSearchTab =
  scaffoldSolidJSTab<AppPrivateSearchTabPayload>({
    title: 'Search',
    getComponentModule: () => import('../sidebarRight/tabs/search'),
    onOpenAfterTimeout: function() {
      (this as any)._onOpenAfterTimeout?.();
    }
  });


export type AppAddMembersExtraCategory = {
  key: string;
  icon: Icon;
  text: LangPackKey;
  statusLangKey?: LangPackKey;
};

export type AppAddMembersPeerLoader = (
  query: string,
  isCurrent: () => boolean
) => Promise<{
  result: PeerId[],
  isEnd: boolean
}>;

type AppAddMembersTabPayload = {
  title: LangPackKey;
  placeholder: LangPackKey;
  type: 'channel' | 'chat' | 'privacy';
  takeOut?: (peerIds: PeerId[], extras?: Set<string>) => Promise<any> | false | void;
  skippable: boolean;
  selectedPeerIds?: PeerId[];
  selectedExtras?: Set<string>;
  extraCategories?: ReadonlyArray<AppAddMembersExtraCategory>;
  extraCategoriesSectionLangKey?: LangPackKey;
  peerType?: SelectSearchPeerType[];
  channelParticipantsPeerId?: PeerId;
  peerLoader?: AppAddMembersPeerLoader;
  exceptSelf?: boolean;
  filterPeerTypeBy?: IsPeerType[] | FilterPeerTypeByFunc;
  limit?: number;
  limitCallback?: () => void;
  attachToPromise?: (promise: Promise<any>) => void;
};

export const AppAddMembersTab =
  scaffoldSolidJSTab<AppAddMembersTabPayload>({
    title: 'GroupAddMembers',
    getComponentModule: () => import('../sidebarLeft/tabs/addMembers')
  });
(AppAddMembersTab as any).noSame = true;
const _origAddMembersInit = (AppAddMembersTab.prototype as any).init;
(AppAddMembersTab.prototype as any).init = function(payload: AppAddMembersTabPayload, overrideTitle?: LangPackKey) {
  return _origAddMembersInit.call(this, payload, overrideTitle || payload.title);
};
