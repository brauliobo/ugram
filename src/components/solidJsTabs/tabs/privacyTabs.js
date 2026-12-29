import {appImManager} from '@lib/appImManagerInstance';
import {i18n} from '@lib/langPack';
import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import {scaffoldVueTabEventable} from '@components/vueTabs/scaffoldVueTabEventable';
import {tabRegistry} from '@components/solidJsTabs/tabRegistry';
import rootScope from '@lib/rootScope';
import {createPasscodeActions} from '@lib/passcode/actions';
import {setQuizHint} from '@components/quizHint';
import apiManagerProxy from '@lib/apiManagerProxy';
import {PRIVACY_NAVIGATION_TARGETS} from '@components/vueTabs/privacyAndSecurityNavigationTargets';
import {createAppSettingsContract} from '@lib/appSettingsContract';
import {toastNew} from '@components/toast';
import {AgeVerificationPopup} from '@components/popups/ageVerification';
import {clearSensitiveSpoilers} from '@components/wrappers/mediaSpoiler';
import {createTabBridge} from '@components/solidJsTabs/tabs/tabBridge';

const appSettingsContract = createAppSettingsContract();

function openPrivacyException(tab, options, extraCategories) {
  tab.slider.createTab(tabRegistry.AppAddMembersTab).open({
    type: 'privacy',
    skippable: true,
    title: options.title,
    placeholder: 'PrivacyModal.Search.Placeholder',
    takeOut: options.onSelected,
    selectedPeerIds: options.selectedPeerIds,
    selectedExtras: options.selectedExtras,
    extraCategories
  });
}

function createPrivacyTabProps(tab, tabId) {
  const bridge = createTabBridge(tab, {
    container: tab.container,
    openException: (options) => openPrivacyException(tab, options)
  });
  return {tab: bridge, tabId};
}

function createPrivacyRuleTab(title, tabId) {
  return scaffoldVueTab({
    title,
    vapor: true,
    getComponentModule: () => import('@components/vueTabs/PrivacyTab.vue'),
    getComponentProps: function() {
      return createPrivacyTabProps(this, tabId);
    }
  });
}

function createPrivacyGlobalTabProps(tab) {
  const bridge = createTabBridge(tab, {
    container: tab.container,
    openException: (options) => openPrivacyException(tab, options, options.allowMiniApps ? [{
      key: 'miniapps',
      icon: 'bot_filled',
      text: 'PrivacyMiniApps',
      statusLangKey: 'PrivacyMiniAppsStatus'
    }] : undefined),
    onPrivacySaved: (promise) => tab.eventListener.dispatchEvent('privacy', promise)
  });
  return {
    tab: bridge,
    globalPrivacy: tab.payload
  };
}

export const AppPasscodeLockTab = scaffoldVueTab({
  title: 'PasscodeLock.Title',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/PasscodeLockTab.vue'),
  getComponentProps: function() {
    const actions = createPasscodeActions({
      rootScope,
      apiManagerProxy,
      setAppSettings: appSettingsContract.set
    });
    const owner = this;
    const makeHint = (title, target = owner) => setQuizHint({
      appendTo: target.scrollable.container,
      duration: 2500,
      from: 'bottom',
      textElement: i18n(title),
      icon: 'premium_lock',
      canCloseOnPeerChange: false
    });
    const tab = {
      container: this.container,
      close: () => this.close(),
      setConfirmationGuard: (guard) => {
        this.isConfirmationNeededOnClose = guard;
      },
      openEnterPassword: (payload, title) => {
        void this.slider.createTab(AppPasscodeEnterPasswordTab).open(payload, title);
      },
      showHint: makeHint,
      getPrivacyTab: () => this.slider.getTab(AppPrivacyAndSecurityTab)
    };
    return {tab, actions};
  },
  onOpenAfterTimeout: async function() {
    this.slider.sliceTabsUntilTab(tabRegistry.AppPrivacyAndSecurityTab, this);
  }
});

export const AppPasscodeEnterPasswordTab = scaffoldVueTab({
  title: 'PasscodeLock.Title',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/PasscodeEnterPasswordTab.vue'),
  getComponentProps: function() {
    return {
      tab: {
        payload: this.payload,
        close: () => this.close(),
        finishEnterPassword: () => {
          this.slider.sliceTabsUntilTab(AppPasscodeLockTab, this);
        },
        setConfirmationGuard: (guard) => {
          this.isConfirmationNeededOnClose = guard;
        }
      }
    };
  }
});

export const AppPrivacyMessagesTab = scaffoldVueTab({
  title: 'PrivacyMessages',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/PrivacyMessagesTab.vue'),
  getComponentProps: function(payload) {
    const baseTab = createPrivacyTabProps(this, 'about').tab;
    return {
      tab: Object.assign(Object.assign({}, baseTab), {
        onSaved: (promise) => {
          payload.onSaved(promise);
        }
      })
    };
  }
});

export const AppPasskeysTab = scaffoldVueTab({
  title: 'Privacy.Passkeys',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/PasskeysTab.vue'),
  getComponentProps: function(payload) {
    return {
      payload,
      managers: {accountManager: this.managers.appAccountManager},
      maxPasskeys: this.managers.apiManager.getAppConfig().then((config) => config.passkeys_account_passkeys_max || 0),
      openPasskeyDetails: (options) => {
        void import('@components/popups/passkey').then(({default: showPasskeyPopup}) => showPasskeyPopup(options));
      }
    };
  }
});

export const AppChangeLoginEmailCodeTab = scaffoldVueTab({
  title: 'EmailSetup.ChangeEmail',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ChangeLoginEmailCodeTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: {
        container: this.container,
        close: () => this.close()
      },
      payload,
      navigation: {
        finish: (isInitialSetup) => {
          toastNew({langPackKey: isInitialSetup ? 'EmailSetup.SetupToast' : 'EmailSetup.ChangeToast'});
          this.slider.sliceTabsUntilTab(tabRegistry.AppSettingsTab, this);
          this.close();
        }
      }
    };
  }
});

export const AppChangeLoginEmailTab = scaffoldVueTab({
  title: 'EmailSetup.ChangeEmail',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ChangeLoginEmailTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: {
        container: this.container,
        close: () => this.close()
      },
      payload,
      managers: {
        appAccountManager: this.managers.appAccountManager
      },
      navigation: {
        openCode: (codePayload) => {
          void this.slider.createTab(AppChangeLoginEmailCodeTab).open(codePayload);
        }
      }
    };
  }
});

export const AppMessagesAutoDeleteTab = scaffoldVueTab({
  title: 'AutoDeleteMessages',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/AutoDeleteMessagesTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this),
      payload,
      managers: {
        appPrivacyManager: this.managers.appPrivacyManager
      }
    };
  }
});

export const AppBlockedUsersTab = scaffoldVueTab({
  title: 'BlockedUsers',
  vapor: true,
  getComponentModule: () => import('@components/sidebarLeft/tabs/blockedUsers.vue'),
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

export const AppPrivacyAboutTab = createPrivacyRuleTab('UserBio', 'about');
export const AppPrivacyCallsTab = createPrivacyRuleTab('PrivacySettings.VoiceCalls', 'calls');
export const AppPrivacyVoicesTab = createPrivacyRuleTab('PrivacyVoiceMessages', 'voices');
export const AppPrivacyAddToGroupsTab = createPrivacyRuleTab('PrivacySettings.Groups', 'addToGroups');
export const AppPrivacyBirthdayTab = createPrivacyRuleTab('Birthday', 'birthday');
export const AppPrivacyForwardMessagesTab = createPrivacyRuleTab('PrivacySettings.Forwards', 'forwardMessages');
export const AppPrivacySavedMusicTab = createPrivacyRuleTab('PrivacySavedMusic', 'savedMusic');
export const AppPrivacyPhoneNumberTab = createPrivacyRuleTab('PrivacyPhone', 'phoneNumber');

export const AppPrivacyProfilePhotoTab = scaffoldVueTab({
  title: 'PrivacyProfilePhoto',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/PrivacyProfilePhotoTab.vue'),
  getComponentProps: function() {
    return {
      tab: createPrivacyTabProps(this, 'profilePhoto').tab,
      managers: {
        appProfileManager: this.managers.appProfileManager
      }
    };
  }
});

export const AppPrivacyLastSeenTab = scaffoldVueTabEventable({
  title: 'PrivacyLastSeen',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/PrivacyLastSeenTab.vue'),
  getComponentProps: function() {
    return createPrivacyGlobalTabProps(this);
  }
});

export const AppPrivacyGiftsTab = scaffoldVueTabEventable({
  title: 'PrivacyGifts',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/PrivacyGiftsTab.vue'),
  getComponentProps: function() {
    return createPrivacyGlobalTabProps(this);
  }
});

export const AppConnectedBotSessionTab = scaffoldVueTabEventable({
  title: 'ChatAutomation.Session',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ConnectedBotSessionTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        middleware: this.middlewareHelper.get()
      }),
      connectedBot: payload.connectedBot,
      eventSource: rootScope,
      managers: {
        appBusinessManager: this.managers.appBusinessManager
      },
      navigation: {
        openAutomation: (connectedBot) => {
          void this.slider.createTab(tabRegistry.AppChatAutomationTab).open({connectedBot});
        },
        openProfile: (peerId) => {
          void appImManager.setInnerPeer({peerId});
        }
      }
    };
  }
});

export const AppActiveSessionsTab = scaffoldVueTabEventable({
  title: 'SessionsTitle',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ActiveSessionsTab.vue'),
  getComponentProps: function(payload) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        middleware: this.middlewareHelper.get(),
        openConnectedBot: (connectedBot) => {
          void this.slider.createTab(AppConnectedBotSessionTab).open({connectedBot});
        }
      }),
      authorizations: payload.authorizations,
      connectedBot: payload.connectedBot,
      eventSource: rootScope,
      managers: {
        accountManager: this.managers.appAccountManager,
        businessManager: this.managers.appBusinessManager
      }
    };
  }
});

export const AppActiveWebSessionsTab = scaffoldVueTabEventable({
  title: 'WebSessionsTitle',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/ActiveWebSessionsTab.vue'),
  getComponentProps: function(authorizations) {
    return {
      tab: createTabBridge(this, {
        container: this.container,
        middleware: this.middlewareHelper.get()
      }),
      authorizations,
      managers: {
        seamlessLoginManager: this.managers.appSeamlessLoginManager
      }
    };
  }
});

const getPrivacyAndSecurityInitArgs = (fromTab) => ({
  appConfig: fromTab.managers.apiManager.getAppConfig(),
  globalPrivacy: fromTab.managers.appPrivacyManager.getGlobalPrivacySettings(),
  webAuthorizations: fromTab.managers.appSeamlessLoginManager.getWebAuthorizations()
});

function createPrivacyAndSecurityNavigation(tab) {
  return {
    createTab(target) {
      const registry = {
        [PRIVACY_NAVIGATION_TARGETS.activeWebSessions]: AppActiveWebSessionsTab,
        [PRIVACY_NAVIGATION_TARGETS.autoDelete]: AppMessagesAutoDeleteTab,
        [PRIVACY_NAVIGATION_TARGETS.blockedUsers]: AppBlockedUsersTab,
        [PRIVACY_NAVIGATION_TARGETS.changeLoginEmail]: AppChangeLoginEmailTab,
        [PRIVACY_NAVIGATION_TARGETS.passkeys]: AppPasskeysTab,
        [PRIVACY_NAVIGATION_TARGETS.passcodeEnter]: AppPasscodeEnterPasswordTab,
        [PRIVACY_NAVIGATION_TARGETS.passcodeLock]: AppPasscodeLockTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyAbout]: AppPrivacyAboutTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyAddToGroups]: AppPrivacyAddToGroupsTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyBirthday]: AppPrivacyBirthdayTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyCalls]: AppPrivacyCallsTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyForwards]: AppPrivacyForwardMessagesTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyGifts]: AppPrivacyGiftsTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyLastSeen]: AppPrivacyLastSeenTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyMessages]: AppPrivacyMessagesTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyPhone]: AppPrivacyPhoneNumberTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyPhoto]: AppPrivacyProfilePhotoTab,
        [PRIVACY_NAVIGATION_TARGETS.privacySavedMusic]: AppPrivacySavedMusicTab,
        [PRIVACY_NAVIGATION_TARGETS.privacyVoices]: AppPrivacyVoicesTab,
        [PRIVACY_NAVIGATION_TARGETS.twoFactorConfirm]: tabRegistry.AppTwoStepVerificationEmailConfirmationTab,
        [PRIVACY_NAVIGATION_TARGETS.twoFactorEnter]: tabRegistry.AppTwoStepVerificationEnterPasswordTab,
        [PRIVACY_NAVIGATION_TARGETS.twoFactorSetup]: tabRegistry.AppTwoStepVerificationTab
      };
      return tab.slider.createTab(registry[target]);
    }
  };
}

export const AppPrivacyAndSecurityTab = scaffoldVueTabEventable({
  title: 'PrivacySettings',
  vapor: true,
  getComponentModule: () => import('@components/vueTabs/PrivacyAndSecurityTab.vue'),
  getComponentProps: async function(payload) {
    return {
      tab: createTabBridge(this, {container: this.container, slider: this.slider}),
      payload,
      managers: {
        appUsersManager: this.managers.appUsersManager,
        appSeamlessLoginManager: this.managers.appSeamlessLoginManager,
        appAccountManager: this.managers.appAccountManager,
        passwordManager: this.managers.passwordManager,
        appStateManager: this.managers.appStateManager,
        appPrivacyManager: this.managers.appPrivacyManager,
        appPaymentsManager: this.managers.appPaymentsManager,
        appDraftsManager: this.managers.appDraftsManager
      },
      actions: {
        openAgeVerification: () => AgeVerificationPopup.create(),
        openPasskeyDetails: (options) => {
          void import('@components/popups/passkey').then(({default: showPasskeyPopup}) => showPasskeyPopup(options));
        },
        clearSensitiveSpoilers: () => {
          clearSensitiveSpoilers();
        }
      },
      navigation: createPrivacyAndSecurityNavigation(this),
      eventSource: rootScope
    };
  }
});
AppPrivacyAndSecurityTab.getInitArgs = getPrivacyAndSecurityInitArgs;
tabRegistry.AppPrivacyAndSecurityTab = AppPrivacyAndSecurityTab;
