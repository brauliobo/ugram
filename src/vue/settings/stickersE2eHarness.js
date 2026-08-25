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
import StickersTab from '@components/vueTabs/StickersTab.vue';
import createStickerMediaE2eController from './stickerMediaE2eController';
function createSet(installed_date) {
    return {
        _: 'stickerSet',
        id: 31,
        access_hash: 1,
        title: 'Animals',
        short_name: 'animals',
        count: 1,
        hash: 1,
        installed_date
    };
}
function createScrollable() {
    const container = document.createElement('div');
    document.body.append(container);
    return {
        container,
        append: (element) => container.append(element),
        onScroll: () => { }
    };
}
export function mountStickersE2E() {
    const host = document.createElement('div');
    host.className = 'stickers-e2e-host';
    document.body.append(host);
    const target = document.createElement('div');
    host.append(target);
    const scrollable = createScrollable();
    const sentDocumentIds = [];
    let installed = false;
    let sidebarOpenCalls = 0;
    let sidebarCloseCalls = 0;
    let mediaDisposals = 0;
    let mount;
    const state = {
        get installed() {
            return installed;
        },
        sentDocumentIds,
        get sidebarOpenCalls() {
            return sidebarOpenCalls;
        },
        get sidebarCloseCalls() {
            return sidebarCloseCalls;
        },
        get mediaDisposals() {
            return mediaDisposals;
        },
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            window.__stickersVueCleanup = mediaDisposals;
            scrollable.container.remove();
            host.remove();
            delete window.__stickersVueE2E;
        }
    };
    const set = createSet();
    const fullSet = () => ({
        _: 'messages.stickerSet',
        set,
        documents: [{
                _: 'document',
                id: 601,
                access_hash: 1,
                file_reference: [],
                date: 1700000000,
                mime_type: 'image/webp',
                size: 1,
                dc_id: 1,
                attributes: []
            }]
    });
    const covered = {
        _: 'stickerSetCovered',
        set,
        pFlags: {}
    };
    const managers = {
        getFeaturedStickers: () => __awaiter(this, void 0, void 0, function* () { return [covered]; }),
        searchStickerSets: () => __awaiter(this, void 0, void 0, function* () { return [covered]; }),
        getStickerSet: () => __awaiter(this, void 0, void 0, function* () { return fullSet(); }),
        toggleStickerSet: () => __awaiter(this, void 0, void 0, function* () {
            installed = true;
            set.installed_date = 1700000000;
            return true;
        })
    };
    const mediaControllerFactory = () => createStickerMediaE2eController(() => mediaDisposals++);
    mount = mountVue({
        component: StickersTab,
        target,
        props: {
            tab: {
                container: host,
                title: document.createElement('div'),
                listenerSetter: {},
                scrollable
            },
            managers,
            mediaControllerFactory,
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
            }
        }
    });
    window.__stickersVueE2E = state;
    return state;
}
