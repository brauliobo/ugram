var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import '@helpers/peerIdPolyfill';
import { getMiddleware } from '@helpers/middleware';
import { mountVue } from '@/vue';
import NewGroupTab from '@components/vueTabs/NewGroupTab.vue';
function createUser(id, firstName, username) {
    return {
        _: 'user',
        id,
        first_name: firstName,
        username,
        pFlags: {}
    };
}
export function mountNewGroupE2E() {
    const middleware = getMiddleware();
    const host = document.createElement('div');
    host.className = 'new-group-e2e-host';
    document.body.append(host);
    const target = document.createElement('div');
    host.append(target);
    const header = document.createElement('div');
    host.append(header);
    const content = document.createElement('div');
    host.append(content);
    let mount;
    let avatarCleared = false;
    let closed = 0;
    const avatarFile = { _: 'inputFile', id: 8, parts: 1, name: 'group.jpg', md5_checksum: '' };
    const uploadAvatar = {
        file: () => Promise.resolve(avatarFile)
    };
    const users = [createUser(11, 'Alice', 'alice'), createUser(12, 'Bob', 'bob')];
    const state = {
        avatarCleared,
        closed,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middleware.destroy();
            host.remove();
            delete window.__newGroupVueE2E;
            state.avatarCleared = avatarCleared;
        }
    };
    const managers = {
        chats: {
            createChat: (title, userIds) => __awaiter(this, void 0, void 0, function* () {
                state.createdTitle = title;
                state.createdUserIds = userIds;
                return { chatId: 88, missingInvitees: [] };
            }),
            createChannel: () => __awaiter(this, void 0, void 0, function* () { return 88; }),
            inviteToChannel: () => __awaiter(this, void 0, void 0, function* () { return []; }),
            editPhoto: (chatId, inputFile) => __awaiter(this, void 0, void 0, function* () {
                state.editedPhoto = { chatId, inputFile };
                return true;
            })
        },
        users: {
            getUser: (userId) => __awaiter(this, void 0, void 0, function* () { return users.find((user) => user.id === userId) || users[0]; }),
            getSelf: () => __awaiter(this, void 0, void 0, function* () { return createUser(1, 'Me', 'me'); })
        }
    };
    const tab = {
        header,
        title: document.createElement('div'),
        container: host,
        content,
        slider: {},
        middleware: middleware.get(),
        close: () => {
            closed++;
            state.closed = closed;
            return true;
        },
        setConfirmationGuard: () => { }
    };
    const payload = {
        peerIds: [11, 12],
        openAfter: true,
        onCreate: (chatId) => __awaiter(this, void 0, void 0, function* () {
            state.callbackChatId = chatId;
        })
    };
    mount = mountVue({
        component: NewGroupTab,
        target,
        props: {
            tab,
            payload,
            managers,
            navigation: {
                openChat: (chatId) => __awaiter(this, void 0, void 0, function* () {
                    state.openedChatId = chatId;
                })
            },
            handleMissingInvitees: (chatId, missingInvitees) => {
                state.missingInvitees = missingInvitees;
            },
            avatarEditor: {
                container: document.createElement('div'),
                clear: () => {
                    avatarCleared = true;
                    state.avatarCleared = true;
                },
                getUpload: () => uploadAvatar
            }
        }
    });
    window.__newGroupVueE2E = state;
    return state;
}
