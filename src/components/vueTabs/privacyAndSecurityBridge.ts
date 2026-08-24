import type {AccountPassword, GlobalPrivacySettings, Passkey, WebAuthorization} from '@layer';
import ChangeLoginEmailTab from '@components/sidebarLeft/tabs/changeLoginEmail';
import type SidebarSlider from '@components/slider';
import type {SliderSuperTab} from '@components/slider';
import {createStore} from 'solid-js/store';
import {
  AppActiveWebSessionsTab,
  AppBlockedUsersTab,
  AppMessagesAutoDeleteTab,
  AppPasscodeEnterPasswordTab,
  AppPasscodeLockTab,
  AppPasskeysTab,
  AppPrivacyAboutTab,
  AppPrivacyAddToGroupsTab,
  AppPrivacyBirthdayTab,
  AppPrivacyCallsTab,
  AppPrivacyForwardMessagesTab,
  AppPrivacyGiftsTab,
  AppPrivacyLastSeenTab,
  AppPrivacyMessagesTab,
  AppPrivacyPhoneNumberTab,
  AppPrivacyProfilePhotoTab,
  AppPrivacySavedMusicTab,
  AppPrivacyVoicesTab,
  AppTwoStepVerificationEmailConfirmationTab,
  AppTwoStepVerificationEnterPasswordTab,
  AppTwoStepVerificationTab
} from '@components/solidJsTabs/tabs';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {PrivacyAndSecurityManagers} from '@components/vueTabs/privacyAndSecurityModel';
import {wrapEmailPattern} from '@components/popups/emailSetup';

export type PrivacyAndSecurityPrivacyTabId =
  | 'about'
  | 'calls'
  | 'voices'
  | 'addToGroups'
  | 'birthday'
  | 'forwardMessages'
  | 'profilePhoto'
  | 'phoneNumber'
  | 'savedMusic'
  | 'lastSeen'
  | 'gifts'
  | 'messages';

export type PrivacyAndSecurityTabBridge = VueTabBridge & {
  container: HTMLElement,
  slider: SidebarSlider,
  openBlockedUsers: (peerIds: PeerId[]) => void,
  openTwoFactor: (state: AccountPassword) => void,
  openPasskeys: (passkeys: Passkey[]) => void,
  openPasscode: (enabled: boolean) => void,
  openActiveWebSessions: (authorizations: WebAuthorization[], onDestroyed: () => void) => void,
  openAutoDelete: (period: number, onSaved: (period: number) => void) => void,
  openChangeLoginEmail: (isInitialSetup: boolean) => void,
  openPrivacy: (
    tabId: PrivacyAndSecurityPrivacyTabId,
    globalPrivacy: GlobalPrivacySettings | undefined,
    onSaved: (settings: GlobalPrivacySettings) => void
  ) => void
};

export function createPrivacyAndSecurityLegacyBridge(options: {
  tab: Pick<SliderSuperTab, 'slider'>,
  managers: Pick<PrivacyAndSecurityManagers, 'passwordManager'>
}): Omit<PrivacyAndSecurityTabBridge, keyof VueTabBridge | 'container' | 'slider'> {
  const slider = options.tab.slider;

  return {
    openBlockedUsers(peerIds) {
      void slider.createTab(AppBlockedUsersTab).open({peerIds});
    },

    openTwoFactor(state) {
      if(state.pFlags.has_password) {
        void slider.createTab(AppTwoStepVerificationEnterPasswordTab).open({state});
      } else if(state.email_unconfirmed_pattern) {
        void options.managers.passwordManager.resendPasswordEmail();
        void slider.createTab(AppTwoStepVerificationEmailConfirmationTab).open({
          state,
          email: wrapEmailPattern(state.email_unconfirmed_pattern),
          length: 6,
          isFirst: true
        });
      } else {
        void slider.createTab(AppTwoStepVerificationTab).open({state});
      }
    },

    openPasskeys(passkeys) {
      const [passkeyStore, setPasskeys] = createStore(passkeys);
      void slider.createTab(AppPasskeysTab).open({
        passkeys: passkeyStore,
        setPasskeys
      });
    },

    openPasscode(enabled) {
      if(!enabled) {
        void slider.createTab(AppPasscodeLockTab).open();
        return;
      }

      void slider.createTab(AppPasscodeEnterPasswordTab).open({
        buttonText: 'PasscodeLock.Next',
        inputLabel: 'PasscodeLock.EnterYourPasscode',
        onSubmit: async(passcode, _, {isMyPasscode}) => {
          const isCorrect = await isMyPasscode(passcode);
          passcode = '';
          if(!isCorrect) throw {};

          void slider.createTab(AppPasscodeLockTab).open();
        }
      });
    },

    openActiveWebSessions(authorizations, onDestroyed) {
      const webTab = slider.createTab(AppActiveWebSessionsTab);
      webTab.eventListener.addEventListener('destroy', onDestroyed);
      void webTab.open(authorizations);
    },

    openAutoDelete(period, onSaved) {
      void slider.createTab(AppMessagesAutoDeleteTab).open({period, onSaved});
    },

    openChangeLoginEmail(isInitialSetup) {
      void slider.createTab(ChangeLoginEmailTab).open({isInitialSetup});
    },

    openPrivacy(tabId, globalPrivacy, onSaved) {
      if(tabId === 'lastSeen' || tabId === 'gifts') {
        const constructor = tabId === 'lastSeen' ? AppPrivacyLastSeenTab : AppPrivacyGiftsTab;
        const subTab = slider.createTab(constructor);
        subTab.eventListener.addEventListener('privacy', (promise) => {
          void Promise.resolve(promise).then(onSaved);
        });
        void subTab.open(globalPrivacy);
        return;
      }

      if(tabId === 'messages') {
        void slider.createTab(AppPrivacyMessagesTab).open({
          onSaved: (promise) => {
            void Promise.resolve(promise).then(onSaved);
          }
        });
        return;
      }

      const constructors = {
        about: AppPrivacyAboutTab,
        calls: AppPrivacyCallsTab,
        voices: AppPrivacyVoicesTab,
        addToGroups: AppPrivacyAddToGroupsTab,
        birthday: AppPrivacyBirthdayTab,
        forwardMessages: AppPrivacyForwardMessagesTab,
        profilePhoto: AppPrivacyProfilePhotoTab,
        phoneNumber: AppPrivacyPhoneNumberTab,
        savedMusic: AppPrivacySavedMusicTab
      } as const;
      void slider.createTab(constructors[tabId]).open();
    }
  };
}
