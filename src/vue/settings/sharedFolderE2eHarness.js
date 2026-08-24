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
import ListenerSetterClass from '@helpers/listenerSetter';
import { getMiddleware } from '@helpers/middleware';
import { mountVue } from '@/vue';
import SharedFolderTab from '@components/vueTabs/SharedFolderTab.vue';
import { createSharedFolderTabProps } from '@components/vueTabs/sharedFolderModel';
function group(id, eligible) {
    return {
        _: 'channel',
        id,
        access_hash: id,
        title: eligible ? 'Eligible Group' : 'Read-only Channel',
        photo: { _: 'chatPhotoEmpty' },
        date: 1,
        pFlags: { megagroup: true },
        usernames: eligible ? [{ _: 'username', username: 'eligible', pFlags: { active: true } }] : [],
        admin_rights: eligible ? { _: 'chatAdminRights', pFlags: { invite_links: true } } : undefined
    };
}
function createFilter() {
    return {
        _: 'dialogFilterChatlist',
        id: 7,
        title: { _: 'textWithEntities', text: 'E2E shared folder', entities: [] },
        include_peers: [],
        exclude_peers: [],
        pinned_peers: [],
        pFlags: {},
        includePeerIds: [-202, -303, -404]
    };
}
function createInvite(peers) {
    return {
        _: 'exportedChatlistInvite',
        title: 'E2E shared folder',
        url: 'https://t.me/+e2e',
        peers
    };
}
function channelPeer(id) {
    return { _: 'peerChannel', channel_id: id };
}
export function mountSharedFolderE2E() {
    const eligible = group(202, true);
    const added = group(404, true);
    const unshareable = group(303, false);
    const peers = new Map([
        [-202, eligible],
        [-404, added],
        [-303, unshareable]
    ]);
    const filter = createFilter();
    const invite = createInvite([channelPeer(202)]);
    const host = document.createElement('div');
    const target = document.createElement('div');
    const header = document.createElement('div');
    const content = document.createElement('div');
    const title = document.createElement('div');
    const listenerSetter = new ListenerSetterClass();
    const middlewareHelper = getMiddleware();
    host.className = 'shared-folder-e2e-host';
    host.append(target, header, content, title);
    document.body.append(host);
    let currentSelector;
    let mount;
    const state = {
        deleted: 0,
        closed: 0,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            listenerSetter.removeAll();
            middlewareHelper.destroy();
            host.remove();
            delete window.__sharedFolderVueE2E;
        }
    };
    const selectorFactory = (options) => {
        const container = document.createElement('div');
        const list = document.createElement('div');
        const selected = new Set();
        container.className = 'selector shared-folder-selector';
        list.className = 'chatlist';
        container.append(list);
        options.appendTo.append(container);
        const selector = {
            list,
            scrollable: {
                attachBorderListeners: () => { },
                prepend: (...nodes) => list.prepend(...nodes)
            },
            selected,
            checkbox(checked = false) {
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.checked = checked;
                return checkbox;
            },
            addInitial(values) {
                values.forEach((value) => selected.add(value));
            },
            add({ key }) {
                selected.add(key);
                state.selected = [...selected];
                options.onChange();
                return true;
            },
            remove(key) {
                selected.delete(key);
                state.selected = [...selected];
                options.onChange();
                return true;
            },
            renderResultsFunc(peerIds) {
                return options.renderResultsFunc(peerIds);
            },
            destroy() {
                container.remove();
            }
        };
        currentSelector = selector;
        return selector;
    };
    const bridge = {
        createSelector: selectorFactory,
        renderDialog(_a) {
            return __awaiter(this, arguments, void 0, function* ({ peerId, container, selected, checkbox }) {
                const peer = peers.get(peerId);
                const row = document.createElement('div');
                row.className = 'row chatlist-chat';
                row.dataset.peerId = String(peerId);
                row.dataset.testid = `shared-peer-${String(peerId)}`;
                row.textContent = 'title' in peer ? peer.title : 'Private chat';
                checkbox.dataset.testid = `shared-peer-checkbox-${String(peerId)}`;
                checkbox.checked = selected;
                checkbox.addEventListener('change', () => {
                    if (checkbox.checked)
                        currentSelector.add({ key: peerId });
                    else
                        currentSelector.remove(peerId);
                });
                row.prepend(checkbox);
                container.append(row);
                return { container: row, subtitle: row };
            });
        },
        createInviteLink({ onDelete }) {
            const section = document.createElement('div');
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.testid = 'shared-folder-delete-link';
            button.textContent = 'Delete link';
            button.addEventListener('click', () => void onDelete());
            section.append(button);
            return section;
        },
        renderFolderTitle: (title) => document.createTextNode(title.text),
        renderChatMembers: () => document.createTextNode('Members'),
        rejectSelection: (element) => element.classList.add('rejected')
    };
    const managers = {
        appPeersManager: {
            getPeer: (peerId) => __awaiter(this, void 0, void 0, function* () { return peers.get(peerId); })
        },
        filtersStorage: {
            editExportedInvite: (_id, _url, peerIds) => __awaiter(this, void 0, void 0, function* () {
                state.saved = peerIds;
                return Object.assign(Object.assign({}, invite), { peers: peerIds.map((peerId) => channelPeer(Math.abs(peerId))) });
            }),
            deleteExportedInvite: () => __awaiter(this, void 0, void 0, function* () {
                state.deleted++;
                return true;
            })
        }
    };
    const tab = {
        header,
        close: () => {
            state.closed++;
            return true;
        },
        setConfirmationGuard: (guard) => {
            state.guard = guard;
        },
        container: host,
        content,
        title,
        listenerSetter,
        middleware: middlewareHelper.get(),
        managers: managers,
        scrollable: { container: host }
    };
    mount = mountVue({
        component: SharedFolderTab,
        target,
        props: createSharedFolderTabProps({
            tab,
            payload: { filter, chatlistInvite: invite },
            managers,
            bridge,
            loadAnimation: () => __awaiter(this, void 0, void 0, function* () { return undefined; }),
            onDelete: () => { },
            onEdit: () => { }
        })
    });
    window.__sharedFolderVueE2E = state;
    return state;
}
