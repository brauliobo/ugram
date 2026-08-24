var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { mountVue } from '@/vue';
import NewChannelTab from '@components/vueTabs/NewChannelTab.vue';
export function mountNewChannelE2E() {
    const host = document.createElement('div');
    host.className = 'new-channel-e2e-host';
    document.body.append(host);
    const content = document.createElement('div');
    content.className = 'new-channel-e2e-content';
    host.append(content);
    const mountTarget = document.createElement('div');
    mountTarget.className = 'new-channel-e2e-target';
    host.append(mountTarget);
    const header = document.createElement('div');
    header.className = 'new-channel-e2e-header';
    host.append(header);
    let mount;
    let closed = 0;
    let avatarCleared = false;
    const avatarFile = { _: 'inputFile', id: 7, parts: 1, name: 'avatar.jpg', md5_checksum: '' };
    const uploadAvatar = {
        file: () => Promise.resolve(avatarFile)
    };
    const state = {
        avatarCleared,
        closed,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            host.remove();
            delete window.__newChannelVueE2E;
            state.avatarCleared = avatarCleared;
        }
    };
    const managers = {
        createChannel: (options) => __awaiter(this, void 0, void 0, function* () {
            state.createdOptions = options;
            return 77;
        }),
        editPhoto: (channelId, inputFile) => __awaiter(this, void 0, void 0, function* () {
            state.editedPhoto = { channelId, inputFile };
            return true;
        })
    };
    const tab = {
        header,
        container: host,
        content,
        slider: {},
        close: () => {
            closed++;
            state.closed = closed;
            return true;
        },
        setConfirmationGuard: () => { }
    };
    const navigation = {
        appImManager: {
            setInnerPeer: ({ peerId }) => {
                state.openedPeerId = peerId;
            }
        },
        appSidebarLeft: {
            removeTabFromHistory: (historyTab) => {
                state.removedHistoryTab = historyTab;
            }
        },
        addChatUsers: (_a) => __awaiter(this, [_a], void 0, function* ({ peerId }) {
            state.addMembersPeerId = peerId;
        })
    };
    const payload = {
        openAfter: true,
        onCreate: (channelId) => __awaiter(this, void 0, void 0, function* () {
            state.callbackChannelId = channelId;
        })
    };
    mount = mountVue({
        component: NewChannelTab,
        target: mountTarget,
        props: {
            tab,
            payload,
            managers,
            navigation,
            handleChannelsTooMuch: (getPromise) => getPromise(),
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
    window.__newChannelVueE2E = state;
    return state;
}
