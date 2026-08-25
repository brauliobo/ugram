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
import GroupStickersTab from '@components/vueTabs/GroupStickersTab.vue';
import createStickerMediaE2eController from './stickerMediaE2eController';
function stickerSet(id, shortName, emojis) {
    return {
        _: 'stickerSet',
        id,
        access_hash: 1,
        title: emojis ? 'Emoji Faces' : 'Sticker Animals',
        short_name: shortName,
        count: 4,
        hash: 1,
        pFlags: emojis ? { emojis: true } : {}
    };
}
function channel(level) {
    return {
        _: 'channel',
        id: 77,
        access_hash: 1,
        title: 'E2E Group',
        date: 1,
        pFlags: { megagroup: true },
        level
    };
}
function full(stickerSetValue, isEmoji) {
    return {
        _: 'channelFull',
        id: 77,
        about: '',
        participants_count: 1,
        admins_count: 1,
        kicked_count: 0,
        banned_count: 0,
        online_count: 0,
        read_inbox_max_id: 0,
        read_outbox_max_id: 0,
        unread_count: 0,
        bot_info: [],
        stickerset: isEmoji ? undefined : stickerSetValue,
        emojiset: isEmoji ? stickerSetValue : undefined
    };
}
function stickerDocument(id) {
    return {
        _: 'document',
        id,
        attributes: [],
        pFlags: {},
        sticker: 1
    };
}
function createManagers(currentSet, foundSet, isEmoji, applied) {
    const otherSet = stickerSet(isEmoji ? 5 : 6, isEmoji ? 'other_faces' : 'other_animals', isEmoji);
    return {
        appChatsManager: {
            getChat: () => __awaiter(this, void 0, void 0, function* () { return channel(3); }),
            setGroupStickerSet: () => __awaiter(this, void 0, void 0, function* () { return applied(); })
        },
        appProfileManager: {
            getChatFull: () => __awaiter(this, void 0, void 0, function* () { return full(currentSet, isEmoji); })
        },
        appStickersManager: {
            getAllStickers: () => __awaiter(this, void 0, void 0, function* () { return ({ _: 'messages.allStickers', hash: 1, sets: [currentSet, otherSet] }); }),
            getEmojiStickers: () => __awaiter(this, void 0, void 0, function* () { return ({ _: 'messages.allStickers', hash: 1, sets: [currentSet, otherSet] }); }),
            getStickerSet: () => __awaiter(this, void 0, void 0, function* () { return ({ set: foundSet, documents: [stickerDocument(Number(foundSet.id) + 100)] }); }),
            toggleStickerSet: (set) => __awaiter(this, void 0, void 0, function* () {
                set.installed_date = set.installed_date ? undefined : 1;
                return true;
            })
        },
        getAppConfig: () => __awaiter(this, void 0, void 0, function* () { return ({ group_emoji_stickers_level_min: 2 }); })
    };
}
function createTab(container) {
    return {
        header: document.createElement('div'),
        title: document.createElement('div'),
        container,
        middleware: {},
        slider: {},
        close: () => true,
        setConfirmationGuard: () => { }
    };
}
function mountMode(parent, payload, managers, state) {
    const host = document.createElement('div');
    host.className = `group-stickers-e2e-host group-stickers-e2e-${payload.isEmoji ? 'emoji' : 'stickers'}`;
    parent.append(host);
    const target = document.createElement('div');
    host.append(target);
    let mount;
    mount = mountVue({
        component: GroupStickersTab,
        target,
        props: {
            tab: createTab(host),
            payload,
            managers,
            mediaControllerFactory: () => createStickerMediaE2eController(() => state.mediaDisposals++),
            showToastAction: (key) => __awaiter(this, void 0, void 0, function* () {
                state.toasts.push(key);
            }),
            openStickersBotAction: () => __awaiter(this, void 0, void 0, function* () {
                state.botOpenCalls++;
            })
        }
    });
    return () => {
        mount === null || mount === void 0 ? void 0 : mount.unmount();
        mount = undefined;
        host.remove();
    };
}
export function mountGroupStickersE2E() {
    const root = document.createElement('div');
    root.className = 'group-stickers-e2e-root';
    document.body.append(root);
    const state = {
        stickersApplied: false,
        emojiApplied: false,
        openedSetModes: [],
        toasts: [],
        botOpenCalls: 0,
        mediaDisposals: 0,
        destroy: () => { }
    };
    const cleanupStickers = mountMode(root, { chatId: 77 }, createManagers(stickerSet(1, 'animals', false), stickerSet(2, 'search_animals', false), false, () => {
        state.stickersApplied = true;
    }), state);
    const cleanupEmoji = mountMode(root, { chatId: 77, isEmoji: true }, createManagers(stickerSet(3, 'faces', true), stickerSet(4, 'search_faces', true), true, () => {
        state.emojiApplied = true;
    }), state);
    state.destroy = () => {
        cleanupStickers();
        cleanupEmoji();
        window.__groupStickersVueCleanup = state.mediaDisposals;
        root.remove();
        delete window.__groupStickersVueE2E;
    };
    window.__groupStickersVueE2E = state;
    return state;
}
