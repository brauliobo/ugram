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
import EditBotTab from '@components/vueTabs/EditBotTab.vue';
export function mountEditBotE2E() {
    const host = document.createElement('div');
    host.className = 'edit-bot-e2e-host';
    document.body.append(host);
    const target = document.createElement('div');
    host.append(target);
    const content = document.createElement('div');
    content.className = 'edit-bot-e2e-content';
    host.append(content);
    const header = document.createElement('div');
    host.append(header);
    const listenerSetter = new ListenerSetter();
    const middlewareHelper = getMiddleware();
    let mount;
    let closed = 0;
    let avatarCleared = false;
    const checkedUsernames = [];
    const user = {
        _: 'user',
        id: 10,
        first_name: 'Test Bot',
        username: 'testbot',
        usernames: [],
        pFlags: { bot: true }
    };
    const avatarEditor = {
        container: document.createElement('div'),
        clear: () => {
            avatarCleared = true;
            state.avatarCleared = true;
        },
        getUpload: () => undefined
    };
    avatarEditor.container.dataset.testid = 'edit-bot-avatar-editor';
    const state = {
        checkedUsernames,
        closed,
        avatarCleared,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            listenerSetter.removeAll();
            middlewareHelper.destroy();
            host.remove();
            delete window.__editBotVueE2E;
            state.avatarCleared = avatarCleared;
        }
    };
    const managers = {
        appUsersManager: {
            getUser: () => __awaiter(this, void 0, void 0, function* () { return user; }),
            updateUsername: (username) => __awaiter(this, void 0, void 0, function* () {
                state.updatedUsername = username;
            })
        },
        appProfileManager: {
            getBotInfo: () => __awaiter(this, void 0, void 0, function* () {
                return ({
                    _: 'bots.botInfo',
                    name: 'Test Bot',
                    about: 'Initial about',
                    description: 'Description'
                });
            }),
            setBotInfo: (botId, name, about) => __awaiter(this, void 0, void 0, function* () {
                state.setBotInfo = { botId, name: name || '', about: about || '' };
            }),
            uploadProfilePhoto: () => __awaiter(this, void 0, void 0, function* () { })
        },
        appCommunitiesManager: {
            getJoinedCommunities: () => __awaiter(this, void 0, void 0, function* () { return []; })
        }
    };
    const tab = {
        header,
        content,
        container: host,
        listenerSetter,
        middlewareHelper,
        managers: {
            appUsersManager: Object.assign(Object.assign({}, managers.appUsersManager), { checkUsername: (username) => __awaiter(this, void 0, void 0, function* () {
                    checkedUsernames.push(username);
                    return true;
                }) }),
            appProfileManager: managers.appProfileManager,
            appCommunitiesManager: managers.appCommunitiesManager
        },
        slider: {},
        close: () => {
            closed++;
            state.closed = closed;
            return true;
        },
        setConfirmationGuard: () => { }
    };
    const payload = {
        peerId: 10..toPeerId(false),
        bioMaxLength: 128
    };
    mount = mountVue({
        component: EditBotTab,
        target,
        props: {
            tab,
            payload,
            managers,
            legacyWidgets: {
                avatarEditor,
                mountUsernamesSection: false,
                mountCommunity: false
            }
        }
    });
    window.__editBotVueE2E = state;
    return state;
}
