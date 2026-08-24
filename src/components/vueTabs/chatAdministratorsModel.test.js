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
vi.mock('@components/sidebarRight/tabs/chatAdministratorsSource', () => ({ default: vi.fn() }));
vi.mock('@components/sidebarRight/tabs/communityAdministratorsSource', () => ({ default: vi.fn() }));
import { createChatAdministratorsController } from '@components/vueTabs/chatAdministratorsModel';
function makeParticipant(userId = 20) {
    return {
        _: 'channelParticipantAdmin',
        pFlags: { can_edit: true },
        user_id: userId,
        promoted_by: 1,
        date: 1,
        admin_rights: { _: 'chatAdminRights', pFlags: { change_info: true } }
    };
}
function makeSelector(participant) {
    const element = document.createElement('div');
    const selector = {
        container: document.createElement('div'),
        destroy: vi.fn(),
        deletePeerId: vi.fn(),
        getElementByKey: vi.fn(() => undefined),
        participants: new Map([[participant.user_id.toPeerId(false), participant]]),
        renderResultsFunc: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })),
        scrollable: { container: document.createElement('div') },
        element
    };
    return selector;
}
function makeTab(middleware) {
    return {
        header: document.createElement('div'),
        container: document.createElement('div'),
        content: document.createElement('div'),
        middleware: middleware,
        managers: {},
        slider: {},
        close: vi.fn(() => true),
        setConfirmationGuard: vi.fn()
    };
}
describe('chat administrators controller', () => {
    let participant;
    let selector;
    let source;
    let openPermissions;
    let toggleAntiSpam;
    beforeEach(() => {
        participant = makeParticipant();
        selector = makeSelector(participant);
        openPermissions = vi.fn();
        toggleAntiSpam = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        source = {
            canAddAdmins: true,
            antiSpam: { checked: true, disabled: false, toggle: toggleAntiSpam },
            createSelector: vi.fn(() => ({ selector, loadPromise: Promise.resolve() })),
            openAddAdmin: vi.fn((open) => open(participant)),
            openPermissions
        };
    });
    it('loads the source, routes promotion navigation, and cleans the selector', () => __awaiter(void 0, void 0, void 0, function* () {
        const tab = makeTab(() => true);
        const controller = createChatAdministratorsController({
            tab,
            payload: { chatId: 10 },
            sourceFactories: {
                chat: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return source; })),
                community: vi.fn()
            }
        });
        yield controller.start();
        expect(controller.getSnapshot()).toMatchObject({
            canAddAdmins: true,
            antiSpamChecked: true,
            isReady: true
        });
        controller.openPermissions(participant.user_id.toPeerId(false));
        controller.openAddAdmin();
        expect(openPermissions).toHaveBeenCalledTimes(2);
        expect(openPermissions.mock.calls[0][0]).toMatchObject({
            participantId: participant.user_id.toPeerId(false),
            participant
        });
        controller.dispose();
        expect(selector.destroy).toHaveBeenCalledOnce();
        expect(tab.container.classList).not.toContain('chat-administrators-container');
    }));
    it('optimistically toggles anti-spam and rolls back manager failures', () => __awaiter(void 0, void 0, void 0, function* () {
        const tab = makeTab(() => true);
        const controller = createChatAdministratorsController({
            tab,
            payload: { chatId: 10 },
            sourceFactories: { chat: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return source; })), community: vi.fn() }
        });
        yield controller.start();
        expect(yield controller.toggleAntiSpam(false)).toBe(true);
        expect(toggleAntiSpam).toHaveBeenCalledWith(false);
        expect(controller.getSnapshot().antiSpamChecked).toBe(false);
        toggleAntiSpam.mockRejectedValueOnce(new Error('failed'));
        expect(yield controller.toggleAntiSpam(true)).toBe(false);
        expect(controller.getSnapshot().antiSpamChecked).toBe(false);
    }));
    it('does not finish loading after the tab middleware has been cleaned', () => __awaiter(void 0, void 0, void 0, function* () {
        let alive = true;
        let resolveSource;
        const sourcePromise = new Promise((resolve) => {
            resolveSource = resolve;
        });
        const tab = makeTab(() => alive);
        const controller = createChatAdministratorsController({
            tab,
            payload: { communityId: 10 },
            sourceFactories: {
                chat: vi.fn(),
                community: vi.fn(() => sourcePromise)
            }
        });
        const start = controller.start();
        alive = false;
        resolveSource(source);
        yield start;
        expect(source.createSelector).not.toHaveBeenCalled();
        controller.dispose();
        expect(selector.destroy).not.toHaveBeenCalled();
    }));
});
