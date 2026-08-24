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
import IncludedChatsTab from '@components/vueTabs/IncludedChatsTab.vue';
import ListenerSetterClass from '@helpers/listenerSetter';
function inputPeer(id) {
    return { _: 'inputPeerUser', user_id: Math.abs(id), access_hash: Math.abs(id) };
}
function createFilter(type) {
    return {
        _: 'dialogFilter',
        id: 7,
        title: { _: 'textWithEntities', text: 'E2E folder', entities: [] },
        pFlags: type === 'included' ? { contacts: true } : { exclude_muted: true },
        pinned_peers: [inputPeer(101), inputPeer(202)],
        include_peers: [inputPeer(101)],
        exclude_peers: [inputPeer(202)],
        pinnedPeerIds: [101, -202],
        includePeerIds: [101],
        excludePeerIds: [-202]
    };
}
function createSelectorFactory(state) {
    return (options) => {
        const container = document.createElement('div');
        const list = document.createElement('div');
        const selected = new Set();
        container.className = 'selector included-chats-selector-legacy';
        list.className = 'chatlist';
        container.append(list);
        options.appendTo.append(container);
        const selector = {
            container,
            list,
            selected,
            add({ key }) {
                selected.add(key);
                options.onChange(selected.size);
                return true;
            },
            remove(key) {
                selected.delete(key);
                options.onChange(selected.size);
                return true;
            },
            addInitial(values) {
                values.forEach((value) => selected.add(value));
                options.onChange(selected.size);
            },
            getSelected() {
                return [...selected];
            },
            checkbox(checked = false) {
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.checked = checked;
                return checkbox;
            },
            destroy() {
                state.selectorDestroyed++;
                container.remove();
            }
        };
        list.__includedChatsSelector = selector;
        void options.renderResultsFunc([101, -202]);
        return selector;
    };
}
function createDialogRenderer() {
    return ({ peerId, container, selected, createCheckbox }) => {
        const row = document.createElement('div');
        const lastMessageSpan = document.createElement('span');
        const checkbox = createCheckbox(selected);
        row.className = 'row chatlist-chat';
        row.dataset.peerId = String(peerId);
        row.dataset.testid = `included-peer-${String(peerId)}`;
        row.textContent = peerId === 101 ? 'Included Alice' : 'Included Work group';
        lastMessageSpan.className = 'last-message';
        row.append(checkbox, lastMessageSpan);
        container.append(row);
        checkbox.addEventListener('change', () => {
            const selector = container.__includedChatsSelector;
            if (checkbox.checked)
                selector === null || selector === void 0 ? void 0 : selector.add({ key: peerId, scroll: false });
            else
                selector === null || selector === void 0 ? void 0 : selector.remove(peerId);
        });
        return lastMessageSpan;
    };
}
export function mountIncludedChatsE2E(type) {
    const host = document.createElement('div');
    const target = document.createElement('div');
    const header = document.createElement('div');
    const content = document.createElement('div');
    const title = document.createElement('div');
    const listenerSetter = new ListenerSetterClass();
    const middlewareHelper = getMiddleware();
    host.className = `included-chats-e2e-host included-chats-e2e-${type}`;
    host.append(target, header, content, title);
    document.body.append(host);
    let mount;
    const state = {
        mode: type,
        closed: 0,
        selectorDestroyed: 0,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            listenerSetter.removeAll();
            middlewareHelper.destroy();
            host.remove();
            delete window.__includedChatsVueE2E;
        }
    };
    const tab = {
        header,
        close: () => {
            state.closed++;
            return true;
        },
        setConfirmationGuard: () => { },
        container: host,
        content,
        title,
        listenerSetter,
        middleware: middlewareHelper.get(),
        managers: {
            appUsersManager: { getContacts: () => __awaiter(this, void 0, void 0, function* () { return []; }) },
            appPeersManager: { getInputPeerById: (id) => __awaiter(this, void 0, void 0, function* () { return inputPeer(Number(id)); }) },
            filtersStorage: { getDialogFilters: () => __awaiter(this, void 0, void 0, function* () { return []; }) },
            dialogsStorage: { getFolderDialogs: () => __awaiter(this, void 0, void 0, function* () { return []; }) }
        }
    };
    mount = mountVue({
        component: IncludedChatsTab,
        target,
        props: {
            tab,
            filter: createFilter(type),
            type,
            onSetFilter: (filter) => {
                state.saved = filter;
            },
            selectorFactory: createSelectorFactory(state),
            dialogRenderer: createDialogRenderer(),
            getAppConfig: () => __awaiter(this, void 0, void 0, function* () {
                return ({
                    dialog_filters_chats_limit_default: 10,
                    dialog_filters_chats_limit_premium: 20
                });
            })
        }
    });
    window.__includedChatsVueE2E = state;
    return state;
}
