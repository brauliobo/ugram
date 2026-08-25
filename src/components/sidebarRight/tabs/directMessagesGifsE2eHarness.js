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
import DirectMessagesTab from '@components/vueTabs/DirectMessagesTab.vue';
import GifsTab from '@components/vueTabs/GifsTab.vue';
import { createSearchFocusController } from '@components/sidebarRight/tabs/emoticonsSearchRoutes';
function createScrollable() {
    const container = document.createElement('div');
    document.body.append(container);
    return {
        container,
        append: (element) => container.append(element),
        onScroll: () => { },
        onScrolledBottom: null
    };
}
function createTabHost(className) {
    const host = document.createElement('div');
    host.className = className;
    document.body.append(host);
    return host;
}
function createChannel(id, linkedMonoforumId, stars) {
    return {
        _: 'channel',
        id,
        title: `Preview ${id}`,
        pFlags: {},
        linked_monoforum_id: linkedMonoforumId,
        send_paid_messages_stars: stars
    };
}
function createGifDocument(id) {
    return {
        _: 'document',
        id,
        access_hash: 1,
        file_reference: [],
        date: 1700000000,
        mime_type: 'video/mp4',
        size: 1,
        dc_id: 1,
        attributes: [{ _: 'documentAttributeAnimated' }]
    };
}
export function mountDirectMessagesGifsE2E() {
    const directHost = createTabHost('direct-messages-e2e-host');
    const gifsHost = createTabHost('gifs-e2e-host');
    const directScrollable = createScrollable();
    const gifsScrollable = createScrollable();
    const directHeader = document.createElement('div');
    document.body.append(directHeader);
    const directTitle = document.createElement('div');
    const gifsTitle = document.createElement('div');
    document.body.append(gifsTitle);
    const directSaveCalls = [];
    const sentDocumentIds = [];
    const gifsFocusController = createSearchFocusController();
    let sidebarOpenCalls = 0;
    let sidebarCloseCalls = 0;
    let destroyed = false;
    const linkedChat = createChannel(200, undefined, 25);
    const directManagers = {
        appChatsManager: {
            getChat: () => linkedChat,
            updateChannelPaidMessagesPrice: (chatId, stars, enabled) => {
                directSaveCalls.push({ chatId, stars, enabled });
            }
        }
    };
    const gifsManagers = {
        appUsersManager: {
            resolveUsername: () => __awaiter(this, void 0, void 0, function* () { return ({ _: 'user', id: 42 }); })
        },
        appInlineBotsManager: {
            getInlineResults: (_peerId, _botId, _query, nextOffset) => __awaiter(this, void 0, void 0, function* () {
                return ({
                    results: [{
                            _: 'botInlineMediaResult',
                            id: nextOffset ? 'gif-2' : 'gif-1',
                            document: createGifDocument(nextOffset ? 502 : 501)
                        }],
                    next_offset: nextOffset ? '' : 'page-2'
                });
            })
        }
    };
    const masonryFactory = (element) => ({
        add(doc) {
            const gif = window.document.createElement('div');
            gif.className = 'gif';
            gif.dataset.docId = String(doc.id);
            element.append(gif);
        },
        clear() {
            element.replaceChildren();
        },
        detach() { }
    });
    const directMount = mountVue({
        component: DirectMessagesTab,
        target: directHost,
        props: {
            tab: {
                header: directHeader,
                close: () => true,
                setConfirmationGuard: () => { },
                container: directHost,
                content: directHost,
                title: directTitle,
                listenerSetter: {},
                scrollable: directScrollable
            },
            payload: { chat: createChannel(100, 200) },
            managers: directManagers,
            appConfig: {}
        }
    });
    const gifsMount = mountVue({
        component: GifsTab,
        target: gifsHost,
        props: {
            tab: {
                container: gifsHost,
                title: gifsTitle,
                listenerSetter: {},
                scrollable: gifsScrollable
            },
            managers: gifsManagers,
            navigation: {
                ensureSidebarOpen: () => {
                    sidebarOpenCalls++;
                },
                sendDocument: (document) => __awaiter(this, void 0, void 0, function* () {
                    sentDocumentIds.push(String(document));
                    return true;
                }),
                closeSidebar: () => {
                    sidebarCloseCalls++;
                },
                closeAfterSend: true
            },
            focusController: gifsFocusController,
            masonryFactory
        }
    });
    const state = {
        directSaveCalls,
        sentDocumentIds,
        get sidebarOpenCalls() {
            return sidebarOpenCalls;
        },
        get sidebarCloseCalls() {
            return sidebarCloseCalls;
        },
        loadNextGifPage: () => {
            var _a;
            void ((_a = gifsScrollable.onScrolledBottom) === null || _a === void 0 ? void 0 : _a.call(gifsScrollable));
        },
        focusGifSearch: () => gifsFocusController.focus(),
        destroy: () => {
            if (destroyed)
                return;
            destroyed = true;
            directMount === null || directMount === void 0 ? void 0 : directMount.unmount();
            gifsMount === null || gifsMount === void 0 ? void 0 : gifsMount.unmount();
            directScrollable.container.remove();
            gifsScrollable.container.remove();
            directHeader.remove();
            gifsTitle.remove();
            directHost.remove();
            gifsHost.remove();
        }
    };
    window.__directMessagesGifsVueE2E = state;
    return state;
}
