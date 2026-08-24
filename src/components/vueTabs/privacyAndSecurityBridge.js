var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ChangeLoginEmailTab from '@components/sidebarLeft/tabs/changeLoginEmail';
import { createStore } from 'solid-js/store';
import { AppActiveWebSessionsTab, AppBlockedUsersTab, AppMessagesAutoDeleteTab, AppPasscodeEnterPasswordTab, AppPasscodeLockTab, AppPasskeysTab, AppPrivacyAboutTab, AppPrivacyAddToGroupsTab, AppPrivacyBirthdayTab, AppPrivacyCallsTab, AppPrivacyForwardMessagesTab, AppPrivacyGiftsTab, AppPrivacyLastSeenTab, AppPrivacyMessagesTab, AppPrivacyPhoneNumberTab, AppPrivacyProfilePhotoTab, AppPrivacySavedMusicTab, AppPrivacyVoicesTab, AppTwoStepVerificationEmailConfirmationTab, AppTwoStepVerificationEnterPasswordTab, AppTwoStepVerificationTab } from '@components/solidJsTabs/tabs';
import { wrapEmailPattern } from '@components/popups/emailSetup';
export function createPrivacyAndSecurityLegacyBridge(options) {
    const slider = options.tab.slider;
    return {
        openBlockedUsers(peerIds) {
            void slider.createTab(AppBlockedUsersTab).open({ peerIds });
        },
        openTwoFactor(state) {
            if (state.pFlags.has_password) {
                void slider.createTab(AppTwoStepVerificationEnterPasswordTab).open({ state });
            }
            else if (state.email_unconfirmed_pattern) {
                void options.managers.passwordManager.resendPasswordEmail();
                void slider.createTab(AppTwoStepVerificationEmailConfirmationTab).open({
                    state,
                    email: wrapEmailPattern(state.email_unconfirmed_pattern),
                    length: 6,
                    isFirst: true
                });
            }
            else {
                void slider.createTab(AppTwoStepVerificationTab).open({ state });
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
            if (!enabled) {
                void slider.createTab(AppPasscodeLockTab).open();
                return;
            }
            void slider.createTab(AppPasscodeEnterPasswordTab).open({
                buttonText: 'PasscodeLock.Next',
                inputLabel: 'PasscodeLock.EnterYourPasscode',
                onSubmit: (passcode_1, _1, _a) => __awaiter(this, [passcode_1, _1, _a], void 0, function* (passcode, _, { isMyPasscode }) {
                    const isCorrect = yield isMyPasscode(passcode);
                    passcode = '';
                    if (!isCorrect)
                        throw {};
                    void slider.createTab(AppPasscodeLockTab).open();
                })
            });
        },
        openActiveWebSessions(authorizations, onDestroyed) {
            const webTab = slider.createTab(AppActiveWebSessionsTab);
            webTab.eventListener.addEventListener('destroy', onDestroyed);
            void webTab.open(authorizations);
        },
        openAutoDelete(period, onSaved) {
            void slider.createTab(AppMessagesAutoDeleteTab).open({ period, onSaved });
        },
        openChangeLoginEmail(isInitialSetup) {
            void slider.createTab(ChangeLoginEmailTab).open({ isInitialSetup });
        },
        openPrivacy(tabId, globalPrivacy, onSaved) {
            if (tabId === 'lastSeen' || tabId === 'gifts') {
                const constructor = tabId === 'lastSeen' ? AppPrivacyLastSeenTab : AppPrivacyGiftsTab;
                const subTab = slider.createTab(constructor);
                subTab.eventListener.addEventListener('privacy', (promise) => {
                    void Promise.resolve(promise).then(onSaved);
                });
                void subTab.open(globalPrivacy);
                return;
            }
            if (tabId === 'messages') {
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
            };
            void slider.createTab(constructors[tabId]).open();
        }
    };
}
