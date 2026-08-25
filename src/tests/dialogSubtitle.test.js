var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@helpers/peerIdPolyfill';
const mocks = vi.hoisted(() => ({
    wrapMessageForReply: vi.fn(),
    wrapPeerTitle: vi.fn()
}));
vi.mock('@components/wrappers/messageForReply', () => ({
    default: mocks.wrapMessageForReply
}));
vi.mock('@components/icon', () => ({
    default: (icon) => {
        const element = document.createElement('span');
        element.dataset.icon = icon;
        return element;
    }
}));
vi.mock('@components/wrappers/peerTitle', () => ({
    default: mocks.wrapPeerTitle
}));
vi.mock('@lib/langPack', () => ({
    i18n: (key) => document.createTextNode(key)
}));
import renderDialogSubtitleParts from '@components/wrappers/dialogSubtitle';
describe('renderDialogSubtitleParts', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.wrapMessageForReply.mockImplementation((_a) => __awaiter(void 0, [_a], void 0, function* ({ message }) {
            const fragment = document.createDocumentFragment();
            fragment.append(message._ === 'messageService' ?
                'service preview' :
                message.message);
            return fragment;
        }));
        mocks.wrapPeerTitle.mockImplementation(({peerId}) => {
            const title = document.createElement('span');
            title.textContent = `Peer ${peerId}`;
            return title;
        });
    });
    it('uses the shared message renderer for service messages', () => __awaiter(void 0, void 0, void 0, function* () {
        const message = {
            _: 'messageService',
            pFlags: {},
            peerId: (-1),
            fromId: (-1),
            mid: 1,
            date: 1,
            action: { _: 'messageActionChatCreate' }
        };
        const parts = yield renderDialogSubtitleParts({
            peerId: message.peerId,
            isSaved: false,
            lastMessage: message,
            middleware: (value) => value,
            textColor: 'secondary-text-color'
        });
        expect(mocks.wrapMessageForReply).toHaveBeenCalledWith(expect.objectContaining({ message }));
        expect(parts.map((part) => part.textContent).join(''))
            .toBe('service preview');
    }));
    it('keeps the standard Draft prefix and renders draft text once', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        const draftMessage = {
            _: 'draftMessage',
            pFlags: {},
            date: 1,
            message: 'draft body'
        };
        const parts = yield renderDialogSubtitleParts({
            peerId: (-1),
            isSaved: false,
            draftMessage,
            middleware: (value) => value,
            textColor: 'secondary-text-color'
        });
        expect(mocks.wrapMessageForReply).toHaveBeenCalledWith(expect.objectContaining({ message: draftMessage }));
        expect((_a = parts[0].querySelector('.danger')) === null || _a === void 0 ? void 0 : _a.textContent)
            .toBe('Draft: ');
        expect(parts.map((part) => part.textContent).join(''))
            .toBe('Draft: draft body');
    }));
    it('uses the shared peer title renderer when no override is supplied', () => __awaiter(void 0, void 0, void 0, function* () {
        const message = {
            _: 'message',
            pFlags: {},
            peerId: (-1),
            fromId: (-2),
            mid: 1,
            date: 1,
            message: 'hello'
        };
        const parts = yield renderDialogSubtitleParts({
            peerId: message.peerId,
            isSaved: false,
            lastMessage: message,
            middleware: (value) => value,
            textColor: 'secondary-text-color'
        });
        expect(mocks.wrapPeerTitle).toHaveBeenCalledWith({
            peerId: message.fromId,
            onlyFirstName: true
        });
        expect(parts.map((part) => part.textContent).join(''))
            .toBe('Peer -2: hello');
    }));
    it('prepends an aggregate peer through the shared subtitle renderer', () => __awaiter(void 0, void 0, void 0, function* () {
        const peerTitleRenderer = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () {
            const title = document.createElement('span');
            title.textContent = 'Child chat';
            return title;
        }));
        const message = {
            _: 'messageService',
            pFlags: {},
            peerId: (-1),
            fromId: (-1),
            mid: 1,
            date: 1,
            action: { _: 'messageActionChatCreate' }
        };
        const parts = yield renderDialogSubtitleParts({
            peerId: message.peerId,
            isSaved: false,
            lastMessage: message,
            prependPeerId: (-2),
            middleware: (value) => value,
            peerTitleRenderer,
            textColor: 'secondary-text-color'
        });
        expect(peerTitleRenderer).toHaveBeenCalledWith({
            peerId: (-2),
            dialog: true
        });
        expect(parts.map((part) => part.textContent).join(''))
            .toBe('Child chat: service preview');
    }));
});
