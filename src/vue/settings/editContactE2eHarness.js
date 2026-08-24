var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { getMiddleware } from '@helpers/middleware';
import { mountVue } from '@/vue';
import EditContactTab from '@components/vueTabs/EditContactTab.vue';
function createUser() {
    return {
        _: 'user',
        id: 12,
        access_hash: 1,
        first_name: 'Initial',
        last_name: 'Contact',
        phone: '15551234567',
        pFlags: { contact: true }
    };
}
export function mountEditContactE2E() {
    const host = document.createElement('div');
    host.className = 'edit-contact-e2e-host';
    document.body.append(host);
    const target = document.createElement('div');
    const content = document.createElement('div');
    const header = document.createElement('div');
    const title = document.createElement('div');
    host.append(target, content, header, title);
    const middlewareHelper = getMiddleware();
    let mount;
    const user = createUser();
    const state = {
        notes: 0,
        toggles: 0,
        deleted: 0,
        closed: 0,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middlewareHelper.destroy();
            host.remove();
            delete window.__editContactVueE2E;
        }
    };
    const managers = {
        usersManager: {
            isContact: () => __awaiter(this, void 0, void 0, function* () { return true; }),
            getUser: () => __awaiter(this, void 0, void 0, function* () { return user; }),
            addContact: (userId, firstName, lastName, phone, sharePhone) => __awaiter(this, void 0, void 0, function* () {
                state.added = { userId, firstName, lastName, phone, sharePhone };
            }),
            deleteContacts: () => __awaiter(this, void 0, void 0, function* () {
                state.deleted++;
            })
        },
        privacyManager: {
            getPrivacy: () => __awaiter(this, void 0, void 0, function* () { return []; })
        },
        profileManager: {
            getProfile: () => __awaiter(this, void 0, void 0, function* () {
                return ({
                    _: 'userFull',
                    id: 12,
                    about: '',
                    settings: { _: 'peerSettings' },
                    pFlags: {}
                });
            }),
            refreshFullPeer: () => __awaiter(this, void 0, void 0, function* () { }),
            updateUserNote: () => __awaiter(this, void 0, void 0, function* () {
                state.notes++;
            }),
            uploadContactProfilePhoto: () => __awaiter(this, void 0, void 0, function* () { })
        },
        notificationsManager: {
            isPeerLocalMuted: () => false,
            isMuted: () => false
        },
        messagesManager: {
            togglePeerMute: () => __awaiter(this, void 0, void 0, function* () {
                state.toggles++;
            })
        }
    };
    const tab = {
        header,
        content,
        title,
        container: host,
        listenerSetter: undefined,
        middlewareHelper,
        managers: {},
        slider: {},
        close: () => {
            state.closed++;
            return true;
        },
        setConfirmationGuard: () => { }
    };
    mount = mountVue({
        component: EditContactTab,
        target,
        props: {
            tab,
            payload: 12..toPeerId(false),
            managers,
            legacyActions: {
                avatar: { node: document.createElement('div') }
            }
        }
    });
    window.__editContactVueE2E = state;
    return state;
}
