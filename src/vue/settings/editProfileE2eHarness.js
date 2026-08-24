var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ListenerSetter from '@helpers/listenerSetter';
import { getMiddleware } from '@helpers/middleware';
import { mountVue } from '@/vue';
import EditProfileTab from '@components/vueTabs/EditProfileTab.vue';
export function mountEditProfileE2E() {
    const host = document.createElement('div');
    host.className = 'edit-profile-e2e-host';
    document.body.append(host);
    const target = document.createElement('div');
    const content = document.createElement('div');
    const header = document.createElement('div');
    host.append(target, content, header);
    const listenerSetter = new ListenerSetter();
    const middlewareHelper = getMiddleware();
    let mount;
    let uploadAvatar;
    let closed = 0;
    let saved = 0;
    let uploadedAvatar = 0;
    let avatarCleared = false;
    let chatAutomationOpened = 0;
    let confirmationChecks = 0;
    const state = {
        closed,
        saved,
        uploadedAvatar,
        avatarCleared,
        chatAutomationOpened,
        confirmationChecks,
        cancel: () => { },
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            listenerSetter.removeAll();
            middlewareHelper.destroy();
            host.remove();
            delete window.__editProfileVueE2E;
        }
    };
    const avatarContainer = document.createElement('button');
    avatarContainer.type = 'button';
    avatarContainer.className = 'avatar-edit';
    avatarContainer.dataset.testid = 'edit-profile-avatar-bridge';
    avatarContainer.addEventListener('click', () => {
        var _a;
        uploadAvatar = {
            file: () => Promise.resolve({ _: 'inputFile', id: 1 })
        };
        (_a = avatarEditor.onChange) === null || _a === void 0 ? void 0 : _a.call(avatarEditor, uploadAvatar);
    });
    const avatarEditor = {
        container: avatarContainer,
        clear: () => {
            avatarCleared = true;
            state.avatarCleared = true;
        },
        getUpload: () => uploadAvatar,
        onChange: undefined
    };
    const user = {
        _: 'user',
        id: 10,
        first_name: 'Ada',
        last_name: 'Lovelace',
        username: 'ada',
        pFlags: {}
    };
    const userFull = {
        _: 'userFull',
        about: 'Initial bio',
        pFlags: {}
    };
    const connectedBot = {
        _: 'connectedBot',
        bot_id: 22,
        date: 1,
        device: 'Chromium',
        location: 'Local'
    };
    const managers = {
        appUsersManager: {
            updateUsername: () => __awaiter(this, void 0, void 0, function* () { }),
            checkUsername: () => __awaiter(this, void 0, void 0, function* () { return true; })
        },
        appProfileManager: {
            getProfile: () => __awaiter(this, void 0, void 0, function* () { return userFull; }),
            updateProfile: () => __awaiter(this, void 0, void 0, function* () {
                saved++;
                state.saved = saved;
            }),
            uploadProfilePhoto: () => __awaiter(this, void 0, void 0, function* () {
                uploadedAvatar++;
                state.uploadedAvatar = uploadedAvatar;
            }),
            getAdminedPersonalChannels: () => __awaiter(this, void 0, void 0, function* () { return []; }),
            updatePersonalChannel: () => __awaiter(this, void 0, void 0, function* () { })
        },
        appBusinessManager: {
            getConnectedBot: () => __awaiter(this, void 0, void 0, function* () { return connectedBot; })
        }
    };
    const tab = {
        header,
        content,
        container: host,
        listenerSetter,
        middlewareHelper,
        managers,
        slider: {},
        close: () => {
            closed++;
            state.closed = closed;
            return true;
        },
        setConfirmationGuard: (guard) => {
            state.confirmationGuard = guard;
        }
    };
    state.cancel = () => {
        tab.close();
    };
    const props = {
        tab,
        payload: {
            bioMaxLength: 128,
            user,
            userFull,
            connectedBot: Promise.resolve(connectedBot)
        },
        managers,
        legacyWidgets: {
            avatarEditor,
            mountUsernamesSection: false
        },
        connectedBotTitle: () => __awaiter(this, void 0, void 0, function* () { return 'Test Automation Bot'; }),
        openChatAutomation: () => {
            chatAutomationOpened++;
            state.chatAutomationOpened = chatAutomationOpened;
        },
        confirmUnsaved: () => __awaiter(this, void 0, void 0, function* () {
            confirmationChecks++;
            state.confirmationChecks = confirmationChecks;
            return true;
        })
    };
    mount = mountVue({ component: EditProfileTab, target, props });
    window.__editProfileVueE2E = state;
    return state;
}
