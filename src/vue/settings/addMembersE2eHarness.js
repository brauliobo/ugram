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
import AddMembersTab from '@components/vueTabs/AddMembersTab.vue';
function createSelectorFactory(state) {
    return (options) => {
        const selected = new Set();
        const scrollableContainer = document.createElement('div');
        scrollableContainer.className = 'selector-scrollable';
        const list = document.createElement('div');
        list.className = 'chatlist';
        scrollableContainer.append(list);
        options.appendTo.append(scrollableContainer);
        const renderChoice = (peerId, title) => {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'row chatlist-chat';
            row.dataset.peerId = String(peerId);
            row.dataset.testid = `add-members-peer-${String(peerId)}`;
            row.textContent = title;
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            row.append(checkbox);
            row.addEventListener('click', (event) => {
                event.preventDefault();
                if (selected.has(peerId))
                    selector.remove(peerId);
                else
                    selector.add({ key: peerId, title });
                checkbox.checked = selected.has(peerId);
            });
            list.append(row);
        };
        const selector = {
            selected,
            scrollable: {
                container: scrollableContainer,
                append(...elements) {
                    scrollableContainer.append(...elements);
                }
            },
            checkbox() {
                const label = document.createElement('label');
                const input = document.createElement('input');
                input.type = 'checkbox';
                label.append(input);
                return label;
            },
            add({ key }) {
                var _a;
                const added = !selected.has(key);
                selected.add(key);
                if (added)
                    (_a = options.onChange) === null || _a === void 0 ? void 0 : _a.call(options, selected.size, []);
                return true;
            },
            remove(key) {
                var _a;
                if (!selected.delete(key))
                    return false;
                (_a = options.onChange) === null || _a === void 0 ? void 0 : _a.call(options, selected.size, []);
                return true;
            },
            getSelected() {
                return [...selected];
            },
            addInitial(values) {
                values.forEach((key) => selector.add({ key }));
            },
            destroy() {
                state.selectorDestroyed++;
            }
        };
        renderChoice(17, 'Alice');
        renderChoice(18, 'Bob');
        return selector;
    };
}
export function mountAddMembersE2E() {
    const host = document.createElement('div');
    host.className = 'add-members-e2e-host';
    const target = document.createElement('div');
    const content = document.createElement('div');
    const title = document.createElement('div');
    host.append(target, content, title);
    document.body.append(host);
    const middleware = getMiddleware();
    let mount;
    const state = {
        submitted: [],
        closed: 0,
        selectorDestroyed: 0,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middleware.destroy();
            host.remove();
            delete window.__addMembersVueE2E;
        }
    };
    const tab = {
        header: document.createElement('div'),
        close: () => {
            state.closed++;
            return true;
        },
        setConfirmationGuard: () => { },
        container: host,
        content,
        scrollable: {},
        listenerSetter: {},
        middleware: middleware.get(),
        managers: {},
        slider: {}
    };
    mount = mountVue({
        component: AddMembersTab,
        target,
        props: {
            tab,
            payload: {
                title: 'GroupAddMembers',
                placeholder: 'Search',
                type: 'chat',
                skippable: false,
                takeOut: (peerIds, extras) => __awaiter(this, void 0, void 0, function* () {
                    state.submitted.push({ peerIds, extras: extras || new Set() });
                })
            },
            selectorFactory: createSelectorFactory(state)
        }
    });
    window.__addMembersVueE2E = state;
    return state;
}
