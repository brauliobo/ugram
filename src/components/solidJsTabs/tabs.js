var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { SliderSuperTab } from '@components/slider';
import { SliderSuperTabEventable } from '@components/sliderTab';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import {isParticipantAdmin} from '@appManagers/utils/chats/isParticipantAdmin';
import {ChatType} from '@components/chat/chatType';
import appDialogsManager from '@lib/appDialogsManager';
import appImManager from '@lib/appImManager';
import { i18n } from '@lib/langPack';
import { scaffoldVueTab } from '@components/vueTabs/scaffoldVueTab';
import { scaffoldVueTabEventable } from '@components/vueTabs/scaffoldVueTabEventable';
import { SuperTabProvider } from '@components/solidJsTabs/superTabProvider';
import rootScope from '@lib/rootScope';
import useHasFoldersSidebar from '@helpers/solid/foldersSidebar';
import { getChatInviteLinksInitArgs } from '@components/sidebarRight/tabs/chatInviteLinkShared';
import lottieLoader from '@lib/lottie/lottieLoader';
import { deleteFolder as deleteEditFolder, getEditFolderInitArgs } from '@components/sidebarLeft/tabs/editFolderShared';
import {createPasscodeActions} from '@lib/passcode/actions';
import { setQuizHint } from '@components/quizHint';
import { createArchivedAdapter } from '@components/vueTabs/archivedAdapter';
import { mountLegacyAnimation } from '@components/vueTabs/legacyAnimation';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import appDownloadManager from '@lib/appDownloadManager';
import {createAppGroupPermissionsVueTab} from '@components/vueTabs/groupPermissionsRegistration';
import apiManagerProxy from '@lib/apiManagerProxy';
import PopupElement from '@components/popups';
import { PRIVACY_NAVIGATION_TARGETS } from '@components/vueTabs/privacyAndSecurityNavigationTargets';
import pause from '@helpers/schedulers/pause';
import {createAppSettingsContract} from '@lib/appSettingsContract';
import {toastNew} from '@components/toast';
import {createChatAutomationRecipientsPayload} from '@components/vueTabs/chatAutomationActions';

const appSettingsContract = createAppSettingsContract();
export const AppPasscodeLockTab = scaffoldVueTab({
    title: 'PasscodeLock.Title',
    getComponentModule: () => import('../vueTabs/PasscodeLockTab.vue'),
    getComponentProps: function () {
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
    onOpenAfterTimeout: function () {
        return __awaiter(this, void 0, void 0, function* () {
            // Remove the previous enter password tab
            this.slider.sliceTabsUntilTab(SuperTabProvider.allTabs.AppPrivacyAndSecurityTab, this);
        });
    }
});
export const AppPasscodeEnterPasswordTab = scaffoldVueTab({
    title: 'PasscodeLock.Title',
    getComponentModule: () => import('../vueTabs/PasscodeEnterPasswordTab.vue'),
    getComponentProps: function () {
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
    getComponentModule: () => import('../vueTabs/PrivacyMessagesTab.vue'),
    getComponentProps: function (payload) {
        const baseTab = createPrivacyTabProps(this, 'about').tab;
        return {
            tab: Object.assign(Object.assign({}, baseTab), { onSaved: (promise) => {
                    payload.onSaved(promise);
                } })
        };
    }
});
export const AppDirectMessagesTab = scaffoldVueTab({
    title: 'ChannelDirectMessages.Settings.Title',
    getComponentModule: () => import('../vueTabs/DirectMessagesTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
export const AppNotificationsTab = scaffoldVueTab({
    title: 'Telegram.NotificationSettingsViewController',
    getComponentModule: () => import('../vueTabs/NotificationsSettingsTab.vue'),
    getComponentProps: function () {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            }
        };
        return { tab };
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
export const AppEditProfileTab = scaffoldVueTab({
    title: 'EditAccount.Title',
    getComponentModule: () => import('../vueTabs/EditProfileTab.vue'),
    getComponentProps: function (payload) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            content: this.content,
            listenerSetter: this.listenerSetter,
            middlewareHelper: this.middlewareHelper,
            managers: this.managers,
            slider: this.slider
        };
        const managers = {
            appUsersManager: this.managers.appUsersManager,
            appProfileManager: this.managers.appProfileManager,
            appBusinessManager: this.managers.appBusinessManager,
            appUsernamesManager: this.managers.appUsernamesManager
        };
        return {
            tab,
            payload,
            managers,
            eventSource: rootScope,
            navigation: {
                openChatAutomation: (connectedBot) => {
                    void this.slider.createTab(AppChatAutomationTab).open({ connectedBot });
                }
            }
        };
    }
});
AppEditProfileTab.noSame = true;
export const AppChatAutomationTab = scaffoldVueTab({
    title: 'ChatAutomation.Title',
    getComponentModule: () => import('../vueTabs/ChatAutomationTab.vue'),
    getComponentProps: function (payload) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            middleware: this.middlewareHelper.get()
        };
        return {
            tab,
            connectedBot: payload.connectedBot,
            managers: {
                appBusinessManager: this.managers.appBusinessManager,
                appUsersManager: this.managers.appUsersManager
            },
            navigation: {
                openRecipientsPicker: (options, onSelected) => {
                    void this.slider.createTab(AppAddMembersTab).open(
                        createChatAutomationRecipientsPayload(options, onSelected)
                    );
                },
                openPeer: (peerId) => {
                    void import('@lib/appImManager').then(({ default: appImManager }) => {
                        appImManager.setInnerPeer({ peerId });
                    });
                }
            }
        };
    }
});
AppChatAutomationTab.noSame = true;
export const AppKeyboardShortcutsTab = scaffoldVueTab({
    title: 'KeyboardShortcuts.Title',
    getComponentModule: () => import('../vueTabs/KeyboardShortcutsTab.vue'),
    getComponentProps: function () {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            }
        };
        return { tab };
    }
});
export const AppAdminRecentActionsTab = scaffoldVueTab({
    title: 'RecentActions',
    getComponentModule: () => import('../vueTabs/AdminRecentActionsTab.vue'),
    getComponentProps: function (payload) {
        const owner = this;
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            content: this.content,
            scrollable: this.scrollable,
            slider: this.slider,
            managers: this.managers,
            middleware: this.middlewareHelper.get()
        };
        const managers = {
            appChatsManager: this.managers.appChatsManager,
            appProfileManager: this.managers.appProfileManager
        };
        const navigation = {
            openLogMessage(intent) {
                return owner.managers.appMessagesManager.saveLogsMessage(
                    intent.channelId.toPeerId(true),
                    intent.message
                ).then((message) => appImManager.setPeer({
                    messages: [message],
                    peerId: intent.channelId.toPeerId(true),
                    type: ChatType.Static
                }));
            },
            openParticipantPermissions(channelId, peerId) {
                return owner.managers.appProfileManager.getParticipant(channelId, peerId).then((participant) => {
                    if(!participant) throw new Error('Participant is no longer available');
                    openUserPermissionsTab(owner.slider, channelId, participant, isParticipantAdmin(participant));
                    return pause(200);
                }).catch(() => toastNew({langPackKey: 'AdminRecentActions.UserNotMemberAnymore'}));
            },
            viewChat(nextPayload) {
                appSettingsContract.set('logsDiffView', false);
                owner.close();
                return appImManager.setInnerPeer({
                    peerId: nextPayload.channelId.toPeerId(true),
                    type: ChatType.Logs
                });
            }
        };
        return {managers, navigation, payload, tab};
    }
});
export const AppPasskeysTab = scaffoldVueTab({
    title: 'Privacy.Passkeys',
    getComponentModule: () => import('../vueTabs/PasskeysTab.vue'),
    getComponentProps: function (payload) {
        return {
            payload,
            managers: { accountManager: this.managers.appAccountManager },
            maxPasskeys: this.managers.apiManager.getAppConfig().then((config) => config.passkeys_account_passkeys_max || 0),
            openPasskeyDetails: (options) => {
                void import('@components/popups/passkey').then(({default: showPasskeyPopup}) => showPasskeyPopup(options));
            }
        };
    }
});
export const AppChangeLoginEmailCodeTab = scaffoldVueTab({
    title: 'EmailSetup.ChangeEmail',
    getComponentModule: () => import('../vueTabs/ChangeLoginEmailCodeTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                container: this.container,
                close: () => this.close()
            },
            payload,
            navigation: {
                finish: (isInitialSetup) => {
                    toastNew({langPackKey: isInitialSetup ? 'EmailSetup.SetupToast' : 'EmailSetup.ChangeToast'});
                    this.slider.sliceTabsUntilTab(AppSettingsTab, this);
                    this.close();
                }
            }
        };
    }
});
export const AppChangeLoginEmailTab = scaffoldVueTab({
    title: 'EmailSetup.ChangeEmail',
    getComponentModule: () => import('../vueTabs/ChangeLoginEmailTab.vue'),
    getComponentProps: function (payload) {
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
    getComponentModule: () => import('../vueTabs/AutoDeleteMessagesTab.vue'),
    getComponentProps: function (payload) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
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
export const AppArchiveSettingsTab = scaffoldVueTab({
    title: 'ArchiveSettings',
    getComponentModule: () => import('../vueTabs/ArchiveSettingsTab.vue'),
    getComponentProps: function () {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            }
        };
        return { tab };
    }
});
export const AppGeneralSettingsTab = scaffoldVueTab({
    title: 'Telegram.GeneralSettingsViewController',
    getComponentModule: () => import('../vueTabs/GeneralSettingsTab.vue'),
    getComponentProps: function () {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            }
        };
        return {
            tab,
            openChatBackground: () => this.slider.createTab(AppChatBackgroundTab).open(),
            openPowerSaving: () => this.slider.createTab(AppPowerSavingTab).open()
        };
    }
});
export const AppChatBackgroundTab = scaffoldVueTab({
    title: 'ChatBackground',
    getComponentModule: () => import('../vueTabs/ChatBackgroundSettingsTab.vue'),
    getComponentProps: function () {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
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
export const AppLanguageTab = scaffoldVueTab({
    title: 'Telegram.LanguageViewController',
    getComponentModule: () => import('../vueTabs/LanguageSettingsTab.vue'),
    onOpenAfterTimeout: function () {
        this.header.classList.add('with-border');
        this.container.classList.add('language-container');
    },
    onClose: function () {
        this.header.classList.remove('with-border');
        this.container.classList.remove('language-container');
    }
});
export const AppSpeakersAndCameraTab = scaffoldVueTab({
    title: 'AccountSettings.SpeakersAndCamera',
    getComponentModule: () => import('../vueTabs/SpeakersAndCameraTab.vue'),
    onOpenAfterTimeout: function () {
        this.header.classList.add('with-border');
    },
    onClose: function () {
        this.header.classList.remove('with-border');
    }
});
function createSettingsTabOpener(fromTab, tabConstructor) {
    const getInitArgs = tabConstructor.getInitArgs;
    let args = getInitArgs ? Promise.resolve(getInitArgs(fromTab)).then((value) => [value]) : undefined;
    return () => {
        void (() => __awaiter(this, void 0, void 0, function* () {
            const resolvedArgs = args ? yield args : [];
            const subTab = fromTab.slider.createTab(tabConstructor);
            subTab.open(...resolvedArgs);
            if (subTab instanceof SliderSuperTabEventable && getInitArgs) {
                subTab.eventListener.addEventListener('destroyAfter', (promise) => {
                    args = promise.then(() => Promise.resolve(getInitArgs(fromTab)).then((value) => [value]));
                });
            }
        }))();
    };
}
function createSettingsNavigation(fromTab) {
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
        activeSessions: ({ authorizations, connectedBot, onClose }) => {
            const subTab = fromTab.slider.createTab(AppActiveSessionsTab);
            subTab.eventListener.addEventListener('destroy', onClose, { once: true });
            subTab.open({ authorizations, connectedBot });
        },
        editProfile: () => {
            fromTab.slider.createTab(AppEditProfileTab).open(getEditProfileInitArgs(true));
        }
    };
}
export const AppSettingsTab = scaffoldVueTab({
    title: 'Settings',
    getComponentModule: () => import('../vueTabs/SettingsOverviewTab.vue'),
    getComponentProps: function () {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            scrollable: this.scrollable,
            listenerSetter: this.listenerSetter,
            open: createSettingsNavigation(this)
        };
        return { tab };
    }
});
export const AppUgramSettingsTab = scaffoldVueTab({
    title: 'Ugram.Settings.Title',
    getComponentModule: () => import('../vueTabs/UgramSettingsTab.vue')
});
export const AppQuickReactionTab = scaffoldVueTab({
    title: 'DoubleTapSetting',
    getComponentModule: () => import('../vueTabs/QuickReactionTab.vue'),
    onOpenAfterTimeout: function () {
        this.container.classList.add('quick-reaction-container');
    },
    onClose: function () {
        this.container.classList.remove('quick-reaction-container');
    }
});
export const AppStickersAndEmojiTab = scaffoldVueTab({
    title: 'StickersName',
    getComponentModule: () => import('../vueTabs/StickersAndEmojiTab.vue'),
    getComponentProps: function () {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
                },
                openQuickReaction: () => {
                    this.slider.createTab(AppQuickReactionTab).open();
                }
            },
            managers: {
                stickersManager: this.managers.appStickersManager,
                reactionsManager: this.managers.appReactionsManager,
                emojiManager: this.managers.appEmojiManager
            },
            eventSource: rootScope
        };
    },
    onOpenAfterTimeout: function () {
        this.container.classList.add('stickers-emoji-container');
    },
    onClose: function () {
        this.container.classList.remove('stickers-emoji-container');
    }
});
export const AppContactsTab = scaffoldVueTab({
    title: 'Contacts',
    getComponentModule: () => import('../sidebarLeft/tabs/contacts.vue'),
    getComponentProps: function () {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: () => { },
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
AppContactsTab.noSame = true;
export const AppCallsTab = scaffoldVueTab({
    title: 'PrivacySettings.VoiceCalls',
    getComponentModule: () => import('../sidebarLeft/tabs/calls.vue'),
    getComponentProps: function () {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: () => { },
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
AppCallsTab.noSame = true;
export const AppPowerSavingTab = scaffoldVueTab({
    title: 'LiteMode.Title',
    getComponentModule: () => import('../vueTabs/PowerSavingTab.vue'),
    onOpenAfterTimeout: function () {
        this.container.classList.add('power-saving-container');
    }
});
export const AppBlockedUsersTab = scaffoldVueTab({
    title: 'BlockedUsers',
    getComponentModule: () => import('../sidebarLeft/tabs/blockedUsers.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: () => { },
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
    onOpenAfterTimeout: function () {
        this.scrollable.onScroll();
    }
});
export const AppNewChannelTab = scaffoldVueTab({
    title: 'NewChannel',
    getComponentModule: () => import('../vueTabs/NewChannelTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
AppNewChannelTab.noSame = true;
export const AppBackgroundColorTab = scaffoldVueTab({
    title: 'SetColor',
    getComponentModule: () => import('../vueTabs/BackgroundColorSettingsTab.vue'),
    getComponentProps: function () {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            listenerSetter: this.listenerSetter
        };
        return { tab };
    }
});
export const AppNewGroupTab = scaffoldVueTab({
    title: 'NewGroup',
    getComponentModule: () => import('../vueTabs/NewGroupTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                title: this.title,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
                openChat: (chatId) => {
                    return import('@lib/appImManager').then(({ default: appImManager }) => appImManager.setInnerPeer({ peerId: chatId.toPeerId(true) }));
                }
            }
        };
    }
});
AppNewGroupTab.noSame = true;
function createPrivacyTabProps(tab, tabId) {
    const bridge = {
        header: tab.header,
        close: () => tab.close(),
        setConfirmationGuard: (guard) => {
            tab.isConfirmationNeededOnClose = guard;
        },
        container: tab.container,
        openException: (options) => {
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
    return { tab: bridge, tabId };
}
// ─── Privacy sub-tabs (Vue leaves use their lifecycle to save on close) ───
export const AppPrivacyAboutTab = scaffoldVueTab({
    title: 'UserBio',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function () {
        return createPrivacyTabProps(this, 'about');
    }
});
export const AppPrivacyCallsTab = scaffoldVueTab({
    title: 'PrivacySettings.VoiceCalls',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function () {
        return createPrivacyTabProps(this, 'calls');
    }
});
export const AppPrivacyVoicesTab = scaffoldVueTab({
    title: 'PrivacyVoiceMessages',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function () {
        return createPrivacyTabProps(this, 'voices');
    }
});
export const AppPrivacyAddToGroupsTab = scaffoldVueTab({
    title: 'PrivacySettings.Groups',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function () {
        return createPrivacyTabProps(this, 'addToGroups');
    }
});
export const AppPrivacyBirthdayTab = scaffoldVueTab({
    title: 'Birthday',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function () {
        return createPrivacyTabProps(this, 'birthday');
    }
});
export const AppPrivacyForwardMessagesTab = scaffoldVueTab({
    title: 'PrivacySettings.Forwards',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function () {
        return createPrivacyTabProps(this, 'forwardMessages');
    }
});
export const AppPrivacyProfilePhotoTab = scaffoldVueTab({
    title: 'PrivacyProfilePhoto',
    getComponentModule: () => import('../vueTabs/PrivacyProfilePhotoTab.vue'),
    getComponentProps: function () {
        return {
            tab: createPrivacyTabProps(this, 'profilePhoto').tab,
            managers: {
                appProfileManager: this.managers.appProfileManager
            }
        };
    }
});
export const AppPrivacySavedMusicTab = scaffoldVueTab({
    title: 'PrivacySavedMusic',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function () {
        return createPrivacyTabProps(this, 'savedMusic');
    }
});
export const AppPrivacyPhoneNumberTab = scaffoldVueTab({
    title: 'PrivacyPhone',
    getComponentModule: () => import('../vueTabs/PrivacyTab.vue'),
    getComponentProps: function () {
        return createPrivacyTabProps(this, 'phoneNumber');
    }
});
function createPrivacyGlobalTabProps(tab) {
    const bridge = Object.assign(Object.assign({}, createPrivacyTabProps(tab, 'about').tab), { openException: (options) => {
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
                        icon: 'bot_filled',
                        text: 'PrivacyMiniApps',
                        statusLangKey: 'PrivacyMiniAppsStatus'
                    }] : undefined
            });
        }, onPrivacySaved: (promise) => tab.eventListener.dispatchEvent('privacy', promise) });
    return {
        tab: bridge,
        globalPrivacy: tab.payload
    };
}
export const AppPrivacyLastSeenTab = scaffoldVueTabEventable({
    title: 'PrivacyLastSeen',
    getComponentModule: () => import('../vueTabs/PrivacyLastSeenTab.vue'),
    getComponentProps: function () {
        return createPrivacyGlobalTabProps(this);
    }
});
export const AppPrivacyGiftsTab = scaffoldVueTabEventable({
    title: 'PrivacyGifts',
    getComponentModule: () => import('../vueTabs/PrivacyGiftsTab.vue'),
    getComponentProps: function () {
        return createPrivacyGlobalTabProps(this);
    }
});
export const AppActiveSessionsTab = scaffoldVueTabEventable({
    title: 'SessionsTitle',
    getComponentModule: () => import('../vueTabs/ActiveSessionsTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
                },
                container: this.container,
                middleware: this.middlewareHelper.get(),
                openConnectedBot: (connectedBot) => {
                    void this.slider.createTab(AppConnectedBotSessionTab).open({ connectedBot });
                }
            },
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
export const AppConnectedBotSessionTab = scaffoldVueTabEventable({
    title: 'ChatAutomation.Session',
    getComponentModule: () => import('../vueTabs/ConnectedBotSessionTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
                },
                container: this.container,
                middleware: this.middlewareHelper.get()
            },
            connectedBot: payload.connectedBot,
            eventSource: rootScope,
            managers: {
                appBusinessManager: this.managers.appBusinessManager
            },
            navigation: {
                openAutomation: (connectedBot) => {
                    void this.slider.createTab(AppChatAutomationTab).open({ connectedBot });
                },
                openProfile: (peerId) => {
                    void import('@lib/appImManager').then(({ default: appImManager }) => {
                        appImManager.setInnerPeer({ peerId });
                    });
                }
            }
        };
    }
});
export const AppActiveWebSessionsTab = scaffoldVueTabEventable({
    title: 'WebSessionsTitle',
    getComponentModule: () => import('../vueTabs/ActiveWebSessionsTab.vue'),
    getComponentProps: function (authorizations) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
                },
                container: this.container,
                middleware: this.middlewareHelper.get()
            },
            authorizations,
            managers: {
                seamlessLoginManager: this.managers.appSeamlessLoginManager
            }
        };
    }
});
export const AppAutoDownloadPhotoTab = scaffoldVueTab({
    title: 'AutoDownloadPhotos',
    getComponentModule: () => import('../vueTabs/AutoDownloadSettingsTab.vue'),
    getComponentProps: () => ({ kind: 'photo' })
});
export const AppAutoDownloadVideoTab = scaffoldVueTab({
    title: 'AutoDownloadVideos',
    getComponentModule: () => import('../vueTabs/AutoDownloadSettingsTab.vue'),
    getComponentProps: () => ({ kind: 'video' })
});
export const AppAutoDownloadFileTab = scaffoldVueTab({
    title: 'AutoDownloadFiles',
    getComponentModule: () => import('../vueTabs/AutoDownloadSettingsTab.vue'),
    getComponentProps: () => ({ kind: 'file' })
});
export const AppDataAndStorageTab = scaffoldVueTab({
    title: 'DataSettings',
    getComponentModule: () => import('../vueTabs/DataStorageTab.vue'),
    getComponentProps: function () {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            }
        };
        return {
            tab,
            openAutoDownload: (kind) => {
                const constructors = {
                    photo: AppAutoDownloadPhotoTab,
                    video: AppAutoDownloadVideoTab,
                    file: AppAutoDownloadFileTab
                };
                this.slider.createTab(constructors[kind]).open();
            }
        };
    }
});
export const AppRemovedUsersTab = scaffoldVueTabEventable({
    title: 'ChannelBlacklist',
    getComponentModule: () => import('../vueTabs/RemovedUsersTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
export const AppGifsTab = scaffoldVueTab({
    title: 'SearchGifsTitle',
    getComponentModule: () => import('../vueTabs/GifsTab.vue'),
    getComponentProps: function () {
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
                ensureSidebarOpen: () => import('@components/sidebarRight').then(({ default: appSidebarRight }) => appSidebarRight.toggleSidebar(true)),
                sendDocument: (document, target) => import('@lib/appImManager').then(({ default: appImManager }) => appImManager.chat.input.sendMessageWithDocument({ document, target })),
                closeSidebar: () => import('@components/sidebarRight').then(({ default: appSidebarRight }) => appSidebarRight.onCloseBtnClick()),
                closeAfterSend: () => import('@helpers/mediaSizes').then(({ default: mediaSizes }) => mediaSizes.isMobile)
            }
        };
    }
});
export const AppChatRequestsTab = scaffoldVueTabEventable({
    title: 'MemberRequests',
    getComponentModule: () => import('../vueTabs/ChatRequestsTab.vue'),
    getComponentProps: function (chatId) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
                openPeer: (peerId) => __awaiter(this, void 0, void 0, function* () {
                    const { default: appImManager } = yield import('@lib/appImManager');
                    yield appImManager.setInnerPeer({ peerId });
                })
            }
        };
    }
});
export const AppChatReactionsTab = scaffoldVueTabEventable({
    title: 'Reactions',
    getComponentModule: () => import('../vueTabs/ChatReactionsTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
export const AppChatMembersTab = scaffoldVueTabEventable({
    title: 'GroupMembers',
    getComponentModule: () => import('../vueTabs/ChatMembersTab.vue'),
    getComponentProps: function (chatId) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
export const AppGroupStickersTab = scaffoldVueTab({
    title: ({ isEmoji }) => isEmoji ? 'GroupEmojiPack' : 'GroupStickers',
    getComponentModule: () => import('../vueTabs/GroupStickersTab.vue'),
    getComponentProps: function (payload) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            title: this.title,
            middleware: this.middlewareHelper.get(),
            slider: this.slider,
            managers: this.managers
        };
        const managers = {
            appChatsManager: this.managers.appChatsManager,
            appProfileManager: this.managers.appProfileManager,
            appStickersManager: this.managers.appStickersManager,
            getAppConfig: () => this.managers.apiManager.getAppConfig()
        };
        return { tab, payload, managers, eventSource: rootScope };
    }
});
export const AppChatAdministratorsTab = scaffoldVueTabEventable({
    title: 'PeerInfo.Administrators',
    getComponentModule: () => import('../vueTabs/ChatAdministratorsTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
export const AppEditBotTab = scaffoldVueTab({
    title: 'EditBot.Title',
    getComponentModule: () => import('../vueTabs/EditBotTab.vue'),
    getComponentProps: function (peerId) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            content: this.content,
            listenerSetter: this.listenerSetter,
            slider: this.slider,
            managers: this.managers,
            middlewareHelper: this.middlewareHelper
        };
        const payload = {
            peerId,
            bioMaxLength: this.managers.apiManager.getLimit('bio')
        };
        return {
            tab,
            payload,
            navigation: {
                openAddCommunity: (peerId) => this.slider.createTab(AppAddGroupToCommunityTab).open({peerId}),
                openCommunity: (communityId) => appDialogsManager.toggleForumTabByPeerId(
                    communityId.toPeerId(true),
                    true,
                    false
                )
            },
            managers: {
                appUsersManager: this.managers.appUsersManager,
                appProfileManager: this.managers.appProfileManager,
                appCommunitiesManager: this.managers.appCommunitiesManager
            }
        };
    }
});
export const AppEditContactTab = scaffoldVueTab({
    title: 'Edit',
    getComponentModule: () => import('../vueTabs/EditContactTab.vue'),
    getComponentProps: function (peerId) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            content: this.content,
            title: this.title,
            listenerSetter: this.listenerSetter,
            middlewareHelper: this.middlewareHelper,
            managers: this.managers,
            slider: this.slider
        };
        const managers = {
            usersManager: this.managers.appUsersManager,
            privacyManager: this.managers.appPrivacyManager,
            profileManager: this.managers.appProfileManager,
            notificationsManager: this.managers.appNotificationsManager,
            messagesManager: this.managers.appMessagesManager
        };
        return { tab, payload: peerId, managers };
    }
});
export const AppEditTopicTab = scaffoldVueTab({
    title: (p) => p.threadId ? 'ForumTopic.Title.Edit' : 'NewTopic',
    getComponentModule: () => import('../vueTabs/EditTopicTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
                },
                container: this.container
            },
            payload,
            managers: {
                messagesManager: this.managers.appMessagesManager,
                dialogsStorage: this.managers.dialogsStorage
            },
            navigation: {
                openTopic: (peerId, threadId) => import('@lib/appImManager').then(({ default: appImManager }) => appImManager.setInnerPeer({ peerId, threadId }))
            }
        };
    }
});
export const AppStickersTab = scaffoldVueTab({
    title: 'StickersName',
    getComponentModule: () => import('../vueTabs/StickersTab.vue'),
    getComponentProps: function () {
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
            eventSource: rootScope,
            navigation: {
                ensureSidebarOpen: () => import('@components/sidebarRight').then(({ default: appSidebarRight }) => appSidebarRight.toggleSidebar(true)),
                sendDocument: (document, target) => import('@lib/appImManager').then(({ default: appImManager }) => appImManager.chat.input.sendMessageWithDocument({ document, target })),
                closeSidebar: () => import('@components/sidebarRight').then(({ default: appSidebarRight }) => appSidebarRight.onCloseBtnClick()),
                closeAfterSend: () => import('@helpers/mediaSizes').then(({ default: mediaSizes }) => mediaSizes.isMobile)
            }
        };
    }
});
export const AppChatDiscussionTab = scaffoldVueTabEventable({
    title: 'DiscussionController.Channel.Title',
    getComponentModule: () => import('../vueTabs/ChatDiscussionTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
                openPeer: (peerId) => __awaiter(this, void 0, void 0, function* () {
                    const { default: appImManager } = yield import('@lib/appImManager');
                    yield appImManager.setInnerPeer({ peerId });
                })
            },
            handleChannelsTooMuch: (getPromise) => import('@components/popups/channelsTooMuch')
                .then(({ handleChannelsTooMuch }) => handleChannelsTooMuch(getPromise)),
            createGroup: (_a) => __awaiter(this, [_a], void 0, function* ({ title, onCreated }) {
                const subTab = this.slider.createTab(AppNewGroupTab);
                yield subTab.open({
                    peerIds: [],
                    onCreate: onCreated,
                    openAfter: false,
                    title,
                    asChannel: true
                });
            }),
            removeFromHistory: () => this.slider.removeTabFromHistory(this)
        };
    }
});
export const AppChatTypeTab = scaffoldVueTabEventable({
    title: 'ChannelType',
    getComponentModule: () => import('../vueTabs/ChatTypeTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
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
export const AppUserPermissionsTab = scaffoldVueTabEventable({
    title: (p) => 'communityId' in p ?
        'EditAdmin' :
        (p.addingBot && !p.addingBot.existingAdmin ?
            'AddBot' :
            (p.editingAdmin ? 'EditAdmin' : 'UserRestrictions')),
    getComponentModule: () => import('../vueTabs/UserPermissionsTab.vue'),
    getComponentProps: function (payload) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            content: this.content,
            title: this.title,
            slider: this.slider,
            middleware: this.middlewareHelper.get(),
            listenerSetter: this.listenerSetter,
            managers: this.managers
        };
        const managers = {
            appChatsManager: this.managers.appChatsManager,
            appCommunitiesManager: this.managers.appCommunitiesManager,
            appUsersManager: this.managers.appUsersManager,
            appPeersManager: this.managers.appPeersManager,
            appProfileManager: this.managers.appProfileManager,
            appMessagesManager: this.managers.appMessagesManager
        };
        return { tab, payload, managers, myId: rootScope.myId };
    }
});
// Replaces the legacy AppUserPermissionsTab.openTab static.
export function openUserPermissionsTab(slider, chatId, participant, isAdmin, options) {
    slider.createTab(AppUserPermissionsTab).open(Object.assign({ participant,
        chatId, userId: getParticipantPeerId(participant).toUserId(), editingAdmin: isAdmin }, options));
}
export function openCommunityUserPermissionsTab(slider, communityId, participantId, participant, onUpdated) {
    slider.createTab(AppUserPermissionsTab).open({
        communityId,
        participantId,
        participant,
        editingAdmin: true,
        onUpdated
    });
}
export const AppIncludedChatsTab = scaffoldVueTab({
    title: (p) => p.type === 'included' ? 'FilterAlwaysShow' : 'FilterNeverShow',
    getComponentModule: () => import('../vueTabs/IncludedChatsTab.vue'),
    getComponentProps: function (payload) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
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
export const AppSharedFolderTab = scaffoldVueTabEventable({
    title: 'SharedFolder.Edit.Title',
    getComponentModule: () => import('../vueTabs/SharedFolderTab.vue'),
    getComponentProps: function (payload) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            content: this.content,
            title: this.title,
            listenerSetter: this.listenerSetter,
            middleware: this.middlewareHelper.get()
        };
        return {
            tab,
            payload,
            managers: {
                appPeersManager: this.managers.appPeersManager,
                appProfileManager: this.managers.appProfileManager,
                filtersStorage: this.managers.filtersStorage
            },
            onDelete: () => this.eventListener.dispatchEvent('delete'),
            onEdit: (chatlistInvite) => this.eventListener.dispatchEvent('edit', chatlistInvite)
        };
    }
});
export const AppGroupPermissionsTab = createAppGroupPermissionsVueTab({
    openPermissions: openUserPermissionsTab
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
                [PRIVACY_NAVIGATION_TARGETS.twoFactorConfirm]: AppTwoStepVerificationEmailConfirmationTab,
                [PRIVACY_NAVIGATION_TARGETS.twoFactorEnter]: AppTwoStepVerificationEnterPasswordTab,
                [PRIVACY_NAVIGATION_TARGETS.twoFactorSetup]: AppTwoStepVerificationTab
            };
            return tab.slider.createTab(registry[target]);
        }
    };
}
export const AppPrivacyAndSecurityTab = scaffoldVueTabEventable({
    title: 'PrivacySettings',
    getComponentModule: () => import('../vueTabs/PrivacyAndSecurityTab.vue'),
    getComponentProps: function (payload) {
        return __awaiter(this, void 0, void 0, function* () {
            const tab = { header: this.header, close: () => this.close(), setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
                }, container: this.container, slider: this.slider };
            const managers = {
                appUsersManager: this.managers.appUsersManager,
                appSeamlessLoginManager: this.managers.appSeamlessLoginManager,
                appAccountManager: this.managers.appAccountManager,
                passwordManager: this.managers.passwordManager,
                appStateManager: this.managers.appStateManager,
                appPrivacyManager: this.managers.appPrivacyManager,
                appPaymentsManager: this.managers.appPaymentsManager,
                appDraftsManager: this.managers.appDraftsManager
            };
            return {
                tab,
                payload,
                managers,
                actions: {
                    openAgeVerification: () => import('@components/popups/ageVerification').then(({AgeVerificationPopup}) => AgeVerificationPopup.create()),
                    openPasskeyDetails: (options) => {
                        void import('@components/popups/passkey').then(({default: showPasskeyPopup}) => showPasskeyPopup(options));
                    },
                    clearSensitiveSpoilers: () => {
                        void import('@components/wrappers/mediaSpoiler').then(({clearSensitiveSpoilers}) => clearSensitiveSpoilers());
                    }
                },
                navigation: createPrivacyAndSecurityNavigation(this),
                eventSource: rootScope
            };
        });
    }
});
// Preload (appConfig / globalPrivacy / webAuthorizations) read off the constructor
// by settings.tsx's makeSubTabConfig, matching the old static getInitArgs.
AppPrivacyAndSecurityTab.getInitArgs = getPrivacyAndSecurityInitArgs;
export const AppEditChatInviteLinkTab = scaffoldVueTabEventable({
    title: (p) => p.invite ? 'InviteLinks.Edit' : 'NewLink',
    getComponentModule: () => import('../vueTabs/EditChatInviteLinkTab.vue'),
    getComponentProps: function (payload) {
        return __awaiter(this, void 0, void 0, function* () {
            const appConfig = yield this.managers.apiManager.getAppConfig();
            const tab = {
                header: this.header,
                close: () => this.close(),
                setConfirmationGuard: (guard) => {
                    this.isConfirmationNeededOnClose = guard;
                },
                container: this.container,
                content: this.content,
                managers: this.managers
            };
            const managers = {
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
                onFinish: (chatInvite) => this.eventListener.dispatchEvent('finish', chatInvite)
            };
        });
    }
});
export const AppChatInviteLinkTab = scaffoldVueTabEventable({
    title: 'InviteLink',
    getComponentModule: () => import('../vueTabs/ChatInviteLinkTab.vue'),
    getComponentProps: function (payload) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            title: this.title,
            managers: this.managers
        };
        const managers = {
            appChatsManager: this.managers.appChatsManager,
            appChatInvitesManager: this.managers.appChatInvitesManager
        };
        return {
            tab,
            payload,
            managers,
            navigation: {
                openEditor: (invite) => {
                    const editor = this.slider.createTab(AppEditChatInviteLinkTab);
                    return editor.open({ chatId: payload.chatId, invite });
                },
                openPeer: (peerId) => __awaiter(this, void 0, void 0, function* () {
                    const { default: appImManager } = yield import('@lib/appImManager');
                    yield appImManager.setInnerPeer({ peerId });
                })
            }
        };
    }
});
function openChatInviteEditor(slider, chatId, invite) {
    const editor = slider.createTab(AppEditChatInviteLinkTab);
    return editor.open({ chatId, invite });
}
function openChatInviteDetail(slider, chatId, chatInvite) {
    const detail = slider.createTab(AppChatInviteLinkTab);
    const actions = {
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
export const AppChatInviteLinksTab = Object.assign(scaffoldVueTabEventable({
    title: 'InviteLinks',
    getComponentModule: () => import('../vueTabs/ChatInviteLinksTab.vue'),
    getComponentProps: function (payload) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            content: this.content,
            managers: this.managers,
            scrollable: { container: this.scrollable.container }
        };
        const managers = {
            appChatsManager: this.managers.appChatsManager,
            appProfileManager: this.managers.appProfileManager,
            appChatInvitesManager: this.managers.appChatInvitesManager
        };
        return {
            tab,
            payload,
            managers,
            navigation: {
                openInvite: (invite) => openChatInviteDetail(this.slider, payload.chatId, invite),
                openEditor: (invite) => openChatInviteEditor(this.slider, payload.chatId, invite),
                createInvite: () => openChatInviteEditor(this.slider, payload.chatId),
                openAdmin: (adminId) => {
                    const constructor = this.constructor;
                    return this.slider.createTab(constructor).open({
                        chatId: payload.chatId,
                        adminId,
                        p: getChatInviteLinksInitArgs(payload.chatId, adminId)
                    });
                }
            }
        };
    }
}), { getInitArgs: getChatInviteLinksInitArgs });
export const AppEditChatTab = scaffoldVueTab({
    title: 'Edit',
    getComponentModule: () => import('../vueTabs/EditChatTab.vue'),
    getComponentProps: function (payload) {
        const tab = {
            header: this.header,
            close: () => this.close(),
            setConfirmationGuard: (guard) => {
                this.isConfirmationNeededOnClose = guard;
            },
            container: this.container,
            content: this.content,
            slider: this.slider,
            managers: this.managers
        };
        const managers = {
            appChatsManager: this.managers.appChatsManager,
            appProfileManager: this.managers.appProfileManager
        };
        const navigation = {
            openInviteLinks: (chatId) => this.slider.createTab(AppChatInviteLinksTab).open({
                chatId,
                p: getChatInviteLinksInitArgs(chatId)
            }),
            openChatType: (chatId, chatFull) => this.slider.createTab(AppChatTypeTab).open({ chatId, chatFull }),
            openAdministrators: (chatId) => this.slider.createTab(AppChatAdministratorsTab).open({ chatId }),
            openMembers: (chatId) => this.slider.createTab(AppChatMembersTab).open(chatId),
            openRemovedUsers: (chatId) => this.slider.createTab(AppRemovedUsersTab).open({ chatId }),
            openRequests: (chatId) => this.slider.createTab(AppChatRequestsTab).open(chatId),
            openReactions: (chatId) => this.slider.createTab(AppChatReactionsTab).open({ chatId })
        };
        return {
            tab,
            payload,
            managers,
            navigation,
            onDelete: () => __awaiter(this, void 0, void 0, function* () {
                const { default: PopupDeleteDialog } = yield import('@components/popups/deleteDialog');
                PopupElement.createPopup(PopupDeleteDialog, payload.chatId.toPeerId(true), undefined, (promise) => {
                    promise.then(() => this.close(), () => { });
                });
            })
        };
    }
});
function createCommunityManagementTabBridge(tab) {
    return {
        header: tab.header,
        close: () => tab.close(),
        setConfirmationGuard: (guard) => {
            tab.isConfirmationNeededOnClose = guard;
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
function createCommunityManagementManagers(tab) {
    return {
        appCommunitiesManager: tab.managers.appCommunitiesManager,
        appChatsManager: tab.managers.appChatsManager,
        appProfileManager: tab.managers.appProfileManager
    };
}
function createCommunityManagementNavigation(tab) {
    return {
        openCreateCommunity: (peerId) => tab.slider.createTab(AppCreateCommunityTab).open({ peerId }),
        openCommunityChatSettings: (options) => tab.slider.createTab(AppCommunityChatSettingsTab).open(options),
        openEditCommunity: (communityId) => tab.slider.createTab(AppEditCommunityTab).open({ communityId }),
        openAddChatToCommunity: (communityId) => tab.slider.createTab(AppAddChatToCommunityTab).open({ communityId }),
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
        closeTo: (target) => __awaiter(this, void 0, void 0, function* () {
            const targetTab = target === 'editChat' ?
                tab.slider.getTab(AppEditChatTab) :
                tab.slider.getTab(AppEditCommunityTab);
            return !!targetTab && (yield tab.slider.closeTabsUntilTab(targetTab));
        }),
        openAdministrators: (communityId) => tab.slider.createTab(AppChatAdministratorsTab).open({ communityId }),
        openRemovedUsers: (communityId) => tab.slider.createTab(AppRemovedUsersTab).open({ communityId }),
        openPendingRequests: (communityId) => tab.slider.createTab(AppCommunityPendingRequestsTab).open({ communityId }),
        openLinkedChat: (options) => __awaiter(this, void 0, void 0, function* () {
            const { default: openCommunityLinkedChat } = yield import('@components/communities/openCommunityLinkedChat');
            yield openCommunityLinkedChat(Object.assign(Object.assign({}, options), { managers: tab.managers }));
        }),
        removeLinkedChat: (options) => __awaiter(this, void 0, void 0, function* () {
            const { default: removeChatFromCommunity } = yield import('@components/communities/removeChatFromCommunity');
            return yield removeChatFromCommunity(Object.assign(Object.assign({}, options), { managers: tab.managers }));
        }),
        sliceToEditChat: (editCommunityTab) => __awaiter(this, void 0, void 0, function* () {
            if (tab.slider.getTab(AppEditChatTab)) {
                tab.slider.sliceTabsUntilTab(AppEditChatTab, editCommunityTab);
            }
        })
    };
}
function createCommunityManagementProps(tab) {
    const bridgeTab = createCommunityManagementTabBridge(tab);
    return {
        tab: bridgeTab,
        managers: createCommunityManagementManagers(tab),
        navigation: createCommunityManagementNavigation(tab)
    };
}
export const AppAddGroupToCommunityTab = scaffoldVueTab({
    title: 'Community.AddGroup',
    getComponentModule: () => import('../vueTabs/AddGroupToCommunityTab.vue'),
    getComponentProps: function (payload) {
        return __awaiter(this, void 0, void 0, function* () {
            return Object.assign(Object.assign({}, (yield createCommunityManagementProps(this))), { payload, peer: apiManagerProxy.getPeer(payload.peerId) });
        });
    }
});
export const AppCreateCommunityTab = scaffoldVueTab({
    title: 'Community.Create',
    getComponentModule: () => import('../vueTabs/CreateCommunityTab.vue'),
    getComponentProps: function (payload) {
        return __awaiter(this, void 0, void 0, function* () {
            return Object.assign(Object.assign({}, createCommunityManagementProps(this)), { payload });
        });
    }
});
export const AppCommunityChatSettingsTab = scaffoldVueTab({
    title: (payload) => payload.mode === 'add' ?
        'Community.AddChat' :
        'Community.ChatSettings',
    getComponentModule: () => import('../vueTabs/CommunityChatSettingsTab.vue'),
    getComponentProps: function (payload) {
        return __awaiter(this, void 0, void 0, function* () {
            return Object.assign(Object.assign({}, createCommunityManagementProps(this)), { payload, peer: apiManagerProxy.getPeer(payload.peerId) });
        });
    }
});
export const AppEditCommunityTab = scaffoldVueTab({
    title: 'Community.Edit',
    getComponentModule: () => import('../vueTabs/EditCommunityTab.vue'),
    getComponentProps: function (payload) {
        return __awaiter(this, void 0, void 0, function* () {
            return Object.assign(Object.assign({}, (yield createCommunityManagementProps(this))), { payload });
        });
    }
});
export const AppAddChatToCommunityTab = scaffoldVueTab({
    title: 'Community.AddChat',
    getComponentModule: () => import('../vueTabs/AddChatToCommunityTab.vue'),
    getComponentProps: function (payload) {
        return __awaiter(this, void 0, void 0, function* () {
            return Object.assign(Object.assign({}, (yield createCommunityManagementProps(this))), { payload });
        });
    }
});
export const AppCommunityPendingRequestsTab = scaffoldVueTab({
    title: 'Community.PendingRequests',
    getComponentModule: () => import('../vueTabs/CommunityPendingRequestsTab.vue'),
    getComponentProps: function (payload) {
        return __awaiter(this, void 0, void 0, function* () {
            return Object.assign(Object.assign({}, (yield createCommunityManagementProps(this))), { payload });
        });
    }
});
function createChatFoldersTabBridge(tab) {
    const managers = {
        filtersStorage: tab.managers.filtersStorage,
        dialogsStorage: tab.managers.dialogsStorage,
        appPeersManager: tab.managers.appPeersManager,
        apiManager: tab.managers.apiManager
    };
    return {
        header: tab.header,
        close: () => tab.close(),
        setConfirmationGuard: (guard) => {
            tab.isConfirmationNeededOnClose = guard;
        },
        container: tab.container,
        middleware: tab.middlewareHelper.get(),
        listenerSetter: tab.listenerSetter,
        managers,
        scrollable: tab.scrollable
    };
}
function createChatFoldersNavigation(tab) {
    return {
        openEditFolder: (filter) => tab.slider.createTab(AppEditFolderTab).open(Object.assign(Object.assign({}, getEditFolderInitArgs()), { initFilter: filter }))
    };
}
function createChatFoldersSettings(tab) {
    return __awaiter(this, void 0, void 0, function* () {
        const state = yield tab.managers.appStateManager.getState();
        return {
            tabsInSidebar: !!state.settings.tabsInSidebar,
            setTabsInSidebar: (value) => __awaiter(this, void 0, void 0, function* () {
                const [, setHasFoldersSidebar] = useHasFoldersSidebar();
                setHasFoldersSidebar(value);
                yield tab.managers.appStateManager.setByKey('settings.tabsInSidebar', value);
                const [{ default: appImManager }, { default: appSidebarLeft }] = yield Promise.all([
                    import('@lib/appImManager'),
                    import('@components/sidebarLeft')
                ]);
                appImManager.adjustChatPatternBackground();
                if (!value)
                    appSidebarLeft.showCtrlFTip();
            })
        };
    });
}
function createEditFolderTabBridge(tab) {
    const managers = {
        filtersStorage: {
            reloadMissingPeerIds: (filterId, type) => tab.managers.filtersStorage.reloadMissingPeerIds(filterId, type),
            getExportedInvites: (filterId) => tab.managers.filtersStorage.getExportedInvites(filterId),
            createDialogFilter: (filter) => __awaiter(this, void 0, void 0, function* () { return yield tab.managers.filtersStorage.createDialogFilter(filter); }),
            updateDialogFilter: (filter) => __awaiter(this, void 0, void 0, function* () { return yield tab.managers.filtersStorage.updateDialogFilter(filter); }),
            exportChatlistInvite: (filter) => __awaiter(this, void 0, void 0, function* () {
                const exported = yield tab.managers.filtersStorage.exportChatlistInvite(filter);
                return {
                    filter: exported.filter,
                    invite: exported.invite
                };
            }),
            deleteExportedInvite: (filterId, slug) => tab.managers.filtersStorage.deleteExportedInvite(filterId, slug)
        },
        apiManager: tab.managers.apiManager
    };
    return {
        header: tab.header,
        close: () => tab.close(),
        setConfirmationGuard: (guard) => {
            tab.isConfirmationNeededOnClose = guard;
        },
        container: tab.container,
        title: tab.title,
        middleware: tab.middlewareHelper.get(),
        listenerSetter: tab.listenerSetter,
        managers
    };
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
    return {
        header: tab.header,
        close: () => tab.close(),
        setConfirmationGuard: (guard) => {
            tab.isConfirmationNeededOnClose = guard;
        },
        container: tab.container,
        middleware: tab.middlewareHelper.get(),
        listenerSetter: tab.listenerSetter,
        scrollable: tab.scrollable
    };
}
function createMyStoriesNavigation(tab) {
    return {
        openArchive: (payload) => tab.slider.createTab(AppMyStoriesTab).open(Object.assign(Object.assign(Object.assign({}, getMyStoriesInitArgs()), payload), { isArchive: true })),
        openStory: ({ peerId, stories, index, count, target }) => import('@components/stories/viewer').then(({ createStoriesViewer }) => createStoriesViewer({
            peers: [{ peerId, stories, index, count }],
            index: 0,
            splitByDays: true,
            target: () => target
        })),
        getArchiveCaption: (chatId) => __awaiter(this, void 0, void 0, function* () {
            return (yield tab.managers.appChatsManager.isBroadcast(chatId)) ?
                'ProfileStoriesArchiveChannelHint' :
                'ProfileStoriesArchiveGroupHint';
        })
    };
}
function createMyStoriesAdapter(tab, payload) {
    const peerId = payload.chatId ? payload.chatId.toPeerId(true) : rootScope.myId;
    return {
        peerId,
        storiesManager: tab.managers.appStoriesManager,
        events: rootScope,
        resolvePreview: (story) => {
            const media = story.media.document || story.media.photo;
            const thumb = choosePhotoSize(media, 200, 267);
            return appDownloadManager.downloadMediaURL({ media, thumb });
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
    return {
        header: tab.header,
        close: () => tab.close(),
        setConfirmationGuard: (guard) => {
            tab.isConfirmationNeededOnClose = guard;
        },
        container: tab.container,
        content: tab.content,
        title: tab.title,
        listenerSetter: tab.listenerSetter,
        scrollable: tab.scrollable
    };
}
function getChatFoldersInitArgs() {
    return {
        animationData: lottieLoader.loadAnimationFromURLManually('Folders_1'),
        filters: rootScope.managers.filtersStorage.getDialogFilters()
    };
}
// getInitArgs is read both via makeSubTabConfig (any-cast) and directly (typed)
// by foldersSidebarContent, so expose it on the constructor via Object.assign.
export const AppChatFoldersTab = Object.assign(scaffoldVueTab({
    title: 'ChatList.Filter.List.Title',
    getComponentModule: () => import('../vueTabs/ChatFoldersTab.vue'),
    getComponentProps: function (payload) {
        return __awaiter(this, void 0, void 0, function* () {
            return {
                tab: createChatFoldersTabBridge(this),
                payload,
                navigation: createChatFoldersNavigation(this),
                settings: yield createChatFoldersSettings(this)
            };
        });
    }
}), { getInitArgs: getChatFoldersInitArgs });
// getInitArgs (preload) + deleteFolder (called from createFolderContextMenu and
// chatFolders via the hot-reload guard) are exposed on the constructor.
export const AppEditFolderTab = Object.assign(scaffoldVueTab({
    title: 'FilterHeaderEdit',
    getComponentModule: () => import('../vueTabs/EditFolderTab.vue'),
    getComponentProps: function (payload) {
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
    getComponentModule: () => import('../vueTabs/MyStoriesTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: createMyStoriesTabBridge(this),
            payload,
            adapter: createMyStoriesAdapter(this, payload),
            navigation: createMyStoriesNavigation(this)
        };
    }
}), { getInitArgs: getMyStoriesInitArgs });
export const AppArchivedTab = scaffoldVueTab({
    title: 'ArchivedChats',
    getComponentModule: () => import('../vueTabs/ArchivedTab.vue'),
    getComponentProps: function (payload) {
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
    return {
        header: tab.header,
        container: tab.container,
        close: () => tab.close(),
        setConfirmationGuard: (guard) => {
            tab.isConfirmationNeededOnClose = guard;
        }
    };
}
function createTwoFactorManagers(tab) {
    return { passwordManager: tab.managers.passwordManager };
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
            if (current instanceof SliderSuperTab)
                tab.slider.removeTabFromHistory(current);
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
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationSetTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: createTwoFactorTabBridge(this),
            payload,
            navigation: createTwoFactorNavigation(this)
        };
    }
});
export const AppTwoStepVerificationTab = scaffoldVueTab({
    title: 'TwoStepVerificationTitle',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: createTwoFactorTabBridge(this),
            payload,
            managers: createTwoFactorManagers(this),
            navigation: createTwoFactorNavigation(this)
        };
    }
});
export const AppTwoStepVerificationEnterPasswordTab = scaffoldVueTab({
    title: (p) => (!p.state.pFlags.has_password || p.plainPassword) ? 'PleaseEnterFirstPassword' : 'PleaseEnterCurrentPassword',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationEnterPasswordTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: createTwoFactorTabBridge(this),
            payload,
            managers: createTwoFactorManagers(this),
            navigation: createTwoFactorNavigation(this)
        };
    }
});
export const AppTwoStepVerificationReEnterPasswordTab = scaffoldVueTab({
    title: 'PleaseReEnterPassword',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationReEnterPasswordTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: createTwoFactorTabBridge(this),
            payload,
            managers: createTwoFactorManagers(this),
            navigation: createTwoFactorNavigation(this)
        };
    }
});
export const AppTwoStepVerificationHintTab = scaffoldVueTab({
    title: 'TwoStepAuth.SetupHintTitle',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationHintTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: createTwoFactorTabBridge(this),
            payload,
            navigation: createTwoFactorNavigation(this)
        };
    }
});
export const AppTwoStepVerificationEmailTab = scaffoldVueTab({
    title: 'RecoveryEmailTitle',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationEmailTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: createTwoFactorTabBridge(this),
            payload,
            managers: createTwoFactorManagers(this),
            navigation: createTwoFactorNavigation(this)
        };
    }
});
export const AppTwoStepVerificationEmailConfirmationTab = scaffoldVueTab({
    title: 'TwoStepAuth.RecoveryTitle',
    getComponentModule: () => import('../vueTabs/TwoFactorVerificationEmailConfirmationTab.vue'),
    getComponentProps: function (payload) {
        return {
            tab: createTwoFactorTabBridge(this),
            payload,
            managers: createTwoFactorManagers(this),
            navigation: createTwoFactorNavigation(this)
        };
    }
});
export const AppPrivateSearchTab = scaffoldVueTab({
    title: 'Search',
    getComponentModule: () => import('../vueTabs/PrivateSearchTab.vue'),
    getComponentProps: function (payload) {
        return { tab: this, payload };
    }
});
export const AppAddMembersTab = scaffoldVueTab({
    title: 'GroupAddMembers',
    getComponentModule: () => import('../vueTabs/AddMembersTab.vue'),
    getComponentProps: function (payload) {
        return { tab: this, payload };
    }
});
AppAddMembersTab.noSame = true;
const _origAddMembersInit = AppAddMembersTab.prototype.init;
AppAddMembersTab.prototype.init = function (payload, overrideTitle) {
    return _origAddMembersInit.call(this, payload, overrideTitle || payload.title);
};
