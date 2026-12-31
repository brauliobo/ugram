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
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createChatDiscussionController } from '@components/vueTabs/chatDiscussionModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function channel(id, title, options = {}) {
    var _a;
    return {
        _: 'channel',
        id: id,
        access_hash: 1,
        title,
        username: options.username,
        pFlags: { broadcast: (_a = options.broadcast) !== null && _a !== void 0 ? _a : false },
        admin_rights: options.canChangeInfo === false ? undefined : {
            _: 'chatAdminRights',
            pFlags: { change_info: true }
        }
    };
}
function channelFull(id, linkedChatId, hiddenPrehistory = false) {
    return {
        _: 'channelFull',
        id: id,
        pFlags: { hidden_prehistory: hiddenPrehistory },
        linked_chat_id: linkedChatId
    };
}
function eventSource() {
    const listeners = new Map();
    return {
        addEventListener(name, listener) {
            listeners.set(name, listener);
        },
        removeEventListener(name, listener) {
            if (listeners.get(name) === listener)
                listeners.delete(name);
        },
        dispatch(name, value) {
            var _a;
            (_a = listeners.get(name)) === null || _a === void 0 ? void 0 : _a(value);
        }
    };
}
function createManagers(chats, linkedFull = channelFull(100)) {
    const byId = new Map(chats.map((chat) => [chat.id, chat]));
    const setDiscussionGroup = vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }));
    const managers = ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}}); return __m; })({
        appChatsManager: {
            getChat: vi.fn((chatId) => __awaiter(this, void 0, void 0, function* () { return byId.get(chatId); })),
            getGroupsForDiscussion: vi.fn(() => __awaiter(this, void 0, void 0, function* () {
                return chats.filter((chat) => { var _a; return chat._ === 'channel' && !((_a = chat.pFlags) === null || _a === void 0 ? void 0 : _a.broadcast); });
            })),
            isBroadcast: vi.fn((chatId) => __awaiter(this, void 0, void 0, function* () { return chatId === 100; })),
            isForum: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return false; })),
            isPublic: vi.fn((chatId) => __awaiter(this, void 0, void 0, function* () { return chatId === 100; })),
            setDiscussionGroup
        },
        appProfileManager: {
            getChatFull: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return linkedFull; })),
            getChannelFull: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return linkedFull; }))
        }
    });
    return { managers, setDiscussionGroup, byId };
}
function payload(linkedChatId) {
    return { chatId: 100, linkedChatId };
}
describe('chatDiscussionModel', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });
    it('loads discussion groups, rights, usernames, and linked fallback rows', () => __awaiter(void 0, void 0, void 0, function* () {
        const source = channel(100, 'News', { broadcast: true, username: 'news' });
        const linked = channel(200, 'Comments', { username: 'comments' });
        const { managers } = createManagers([source, linked]);
        const controller = createChatDiscussionController({
            payload: payload(200),
            managers
        });
        expect(yield controller.load()).toBe(true);
        expect(controller.getSnapshot()).toMatchObject({
            status: 'ready',
            isBroadcast: true,
            canChangeInfo: true,
            linkedChatId: 200,
            chatTitle: 'News'
        });
        expect(controller.getSnapshot().rows).toHaveLength(1);
        expect(controller.getSnapshot().rows[0]).toMatchObject({ chatId: 200, username: 'comments' });
        controller.dispose();
    }));
    it('confirms and manager-links a non-forum group through the limit boundary', () => __awaiter(void 0, void 0, void 0, function* () {
        const source = channel(100, 'News', { broadcast: true });
        const group = channel(201, 'Discussion');
        const { managers, setDiscussionGroup } = createManagers([source, group], channelFull(201, undefined, true));
        const confirmLink = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; }));
        const limitHandler = vi.fn((getPromise) => getPromise());
        const controller = createChatDiscussionController({
            payload: payload(),
            managers,
            confirmLink,
            handleChannelsTooMuch: limitHandler
        });
        yield controller.load();
        expect(yield controller.link(201)).toBe('linked');
        expect(confirmLink).toHaveBeenCalledWith({
            chatId: 100,
            groupId: 201,
            isPublicChannel: true,
            isPublicGroup: false,
            hasHiddenPrehistory: true
        });
        expect(limitHandler).toHaveBeenCalledOnce();
        expect(setDiscussionGroup).toHaveBeenCalledWith(100, 201);
        expect(controller.getSnapshot()).toMatchObject({ linkedChatId: 201, busyAction: undefined, status: 'ready' });
        controller.dispose();
    }));
    it('rejects forum links without changing the manager state', () => __awaiter(void 0, void 0, void 0, function* () {
        const source = channel(100, 'News', { broadcast: true });
        const group = channel(202, 'Topics');
        const { managers, setDiscussionGroup } = createManagers([source, group]);
        const confirmLink = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; }));
        const controller = createChatDiscussionController({ payload: payload(), managers, confirmLink });
        const chatsManager = managers.appChatsManager;
        vi.mocked(chatsManager.isForum).mockResolvedValue(true);
        yield controller.load();
        expect(yield controller.link(202)).toBe('forbidden');
        expect(confirmLink).not.toHaveBeenCalled();
        expect(setDiscussionGroup).not.toHaveBeenCalled();
        expect(controller.getSnapshot().busyAction).toBeUndefined();
        controller.dispose();
    }));
    it('unlinks a channel and updates its model after a full-chat event', () => __awaiter(void 0, void 0, void 0, function* () {
        const source = channel(100, 'News', { broadcast: true });
        const group = channel(203, 'Discussion');
        const sourceEvents = eventSource();
        const { managers, setDiscussionGroup } = createManagers([source, group], channelFull(100, 203));
        const controller = createChatDiscussionController({
            payload: payload(203),
            managers,
            eventSource: sourceEvents,
            confirmUnlink: () => __awaiter(void 0, void 0, void 0, function* () { return true; })
        });
        yield controller.load();
        expect(yield controller.unlink()).toBe(true);
        expect(setDiscussionGroup).toHaveBeenCalledWith(100, undefined);
        expect(controller.getSnapshot().linkedChatId).toBeUndefined();
        sourceEvents.dispatch('chat_full_update', 100);
        yield vi.waitFor(() => expect(controller.getSnapshot().linkedChatId).toBe(203));
        controller.dispose();
        sourceEvents.dispatch('chat_full_update', 100);
        expect(managers.appProfileManager.getChannelFull).toHaveBeenCalledOnce();
    }));
    it('cleans loading and action errors, including legacy group close behavior', () => __awaiter(void 0, void 0, void 0, function* () {
        const source = channel(100, 'News', { broadcast: true });
        const group = channel(204, 'Discussion');
        const { managers } = createManagers([source, group]);
        const loadError = new Error('load failed');
        vi.mocked(managers.appChatsManager.getGroupsForDiscussion).mockRejectedValueOnce(loadError);
        const onError = vi.fn();
        const controller = createChatDiscussionController({ payload: payload(), managers, onError });
        expect(yield controller.load()).toBe(false);
        expect(controller.getSnapshot()).toMatchObject({ status: 'error', isLoading: false, busyAction: undefined });
        expect(onError).toHaveBeenCalledWith(loadError);
        controller.dispose();
        const failingManagers = createManagers([source, group]).managers;
        vi.mocked(failingManagers.appChatsManager.setDiscussionGroup).mockRejectedValue(new Error('unlink failed'));
        const close = vi.fn();
        const groupController = createChatDiscussionController({
            payload: { chatId: 204, linkedChatId: 100 },
            managers: Object.assign(Object.assign({}, failingManagers), ((__m) => { mockBackend({chats: {...__m.appChatsManager}}); return __m; })({ appChatsManager: Object.assign(Object.assign({}, failingManagers.appChatsManager), { isBroadcast: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return false; })), getGroupsForDiscussion: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return []; })) }) })),
            confirmUnlink: () => __awaiter(void 0, void 0, void 0, function* () { return true; }),
            close,
            onError
        });
        yield groupController.load();
        expect(yield groupController.unlink()).toBe(false);
        expect(close).toHaveBeenCalledOnce();
        expect(groupController.getSnapshot().busyAction).toBeUndefined();
        groupController.dispose();
    }));
    it('creates a group through the explicit legacy boundary and links it', () => __awaiter(void 0, void 0, void 0, function* () {
        const source = channel(100, 'News', { broadcast: true });
        const group = channel(205, 'Created Discussion');
        const { managers, setDiscussionGroup } = createManagers([source, group]);
        const removeFromHistory = vi.fn();
        let onCreated;
        const createGroup = vi.fn((options) => __awaiter(void 0, void 0, void 0, function* () {
            onCreated = options.onCreated;
        }));
        const controller = createChatDiscussionController({
            payload: payload(),
            managers,
            createGroup,
            removeFromHistory
        });
        yield controller.load();
        expect(yield controller.createGroup()).toBe(true);
        expect(createGroup).toHaveBeenCalledWith(expect.objectContaining({ title: 'News Chat' }));
        yield (onCreated === null || onCreated === void 0 ? void 0 : onCreated(205));
        expect(removeFromHistory).toHaveBeenCalledOnce();
        expect(setDiscussionGroup).toHaveBeenCalledWith(100, 205);
        expect(controller.getSnapshot()).toMatchObject({ linkedChatId: 205, busyAction: undefined, status: 'ready' });
        controller.dispose();
    }));
    it('preserves ready state during background reload and reload errors', async() => {
        const source = channel(100, 'News', {broadcast: true});
        const group = channel(206, 'Discussion');
        const {managers} = createManagers([source, group]);
        const controller = createChatDiscussionController({
            payload: payload(),
            managers
        });
        expect(await controller.load()).toBe(true);
        expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});

        let resolveReload;
        vi.mocked(managers.appChatsManager.getGroupsForDiscussion).mockImplementationOnce(() => new Promise((resolve) => {
            resolveReload = () => resolve([group]);
        }));
        const reloadPromise = controller.load();
        expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});
        await Promise.resolve();
        await Promise.resolve();
        resolveReload();
        expect(await reloadPromise).toBe(true);
        expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});

        vi.mocked(managers.appChatsManager.getGroupsForDiscussion).mockRejectedValueOnce(new Error('refresh failed'));
        expect(await controller.load()).toBe(false);
        expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});
        expect(controller.getSnapshot().error).toBeInstanceOf(Error);
        controller.dispose();
    });
});
