var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
vi.hoisted(() => {
    vi.stubGlobal('Worker', class Worker {
    });
    vi.stubGlobal('IntersectionObserver', class IntersectionObserver {
        observe() { }
        unobserve() { }
        disconnect() { }
    });
    vi.stubGlobal('CSS', { supports: () => false });
});
vi.mock('@components/button', () => ({ default: () => document.createElement('button') }));
vi.mock('@components/buttonIcon', () => ({ default: () => document.createElement('button') }));
vi.mock('@components/checkboxField', () => ({
    default: class CheckboxField {
        constructor() {
            this.input = document.createElement('input');
            this.label = document.createElement('label');
            this.label.append(this.input);
        }
    }
}));
vi.mock('@components/popups/deleteMessages', () => ({ default: class PopupDeleteMessages {
    } }));
vi.mock('@components/popups/forward', () => ({ default: vi.fn() }));
vi.mock('@components/popups/reportAd', () => ({ showSelectedMessagesReport: vi.fn() }));
vi.mock('@components/singleTransition', () => ({
    default: ({ element, className, forwards }) => element.classList.toggle(className, forwards)
}));
vi.mock('@components/popups/sendNow', () => ({ default: class PopupSendNow {
    } }));
vi.mock('@components/appNavigationController', () => ({
    default: {
        pushItem: vi.fn(),
        removeByType: vi.fn()
    }
}));
vi.mock('@environment/touchSupport', () => ({ default: false }));
vi.mock('@lib/langPack', () => ({
    i18n: (key) => document.createTextNode(key),
    _i18n: vi.fn()
}));
vi.mock('@helpers/dom/clickEvent', () => ({ attachClickEvent: vi.fn() }));
vi.mock('@helpers/dom/attachContextMenuListener', () => ({ attachContextMenuListener: vi.fn() }));
vi.mock('@lib/appImManager', () => ({ default: {} }));
vi.mock('@components/popups', () => {
    var _a;
    return ({
        default: (_a = class PopupElement {
            },
            _a.createPopup = vi.fn(),
            _a)
    });
});
vi.mock('@environment/standalone', () => ({ default: false }));
vi.mock('@components/toast', () => ({ toastNew: vi.fn() }));
vi.mock('@components/confirmationPopup', () => ({ default: vi.fn() }));
vi.mock('@components/chat/controlPlate.js', () => ({ default: () => document.createElement('div') }));
import ListenerSetter from '@helpers/listenerSetter';
import '@helpers/peerIdPolyfill';
import ChatSelection from '@components/chat/selection';
import {canSelectMessageBubble} from '@components/chat/selectionPolicy';
const rect = (top) => ({
    x: 0,
    y: top,
    top,
    right: 100,
    bottom: top + 40,
    left: 0,
    width: 100,
    height: 40,
    toJSON: () => ({})
});
const flushPromises = () => __awaiter(void 0, void 0, void 0, function* () {
    yield Promise.resolve();
    yield Promise.resolve();
    yield Promise.resolve();
});
describe('chat album pointer drag selection', () => {
    afterEach(() => {
        document.body.replaceChildren();
        document.body.className = '';
    });
    const createHarness = () => {
        const peerId = 1..toPeerId(false);
        const root = document.createElement('div');
        root.classList.add('bubbles-inner');
        const album = document.createElement('div');
        album.classList.add('bubble', 'is-album', 'is-grouped');
        album.dataset.mid = '101';
        album.dataset.peerId = String(peerId);
        album.getBoundingClientRect = () => rect(100);
        const createItem = (mid, top) => {
            const item = document.createElement('div');
            item.classList.add('grouped-item');
            item.dataset.mid = '' + mid;
            item.dataset.peerId = String(peerId);
            item.getBoundingClientRect = () => rect(top);
            return item;
        };
        const firstItem = createItem(101, 100);
        const secondItem = createItem(102, 140);
        const thirdItem = createItem(103, 180);
        album.append(firstItem, secondItem, thirdItem);
        const text = document.createElement('div');
        text.classList.add('bubble');
        text.dataset.mid = '104';
        text.dataset.peerId = String(peerId);
        text.getBoundingClientRect = () => rect(240);
        root.append(album, text);
        document.body.append(root);
        const bubbles = {
            getBubbleGroupedItems: (bubble) => {
                return Array.from(bubble.querySelectorAll('.grouped-item'));
            },
            getRenderedHistory: () => [],
            skippedMids: new Set(),
            getBubble: vi.fn()
        };
        const input = {
            center: vi.fn().mockResolvedValue(undefined),
            chatInput: document.createElement('div'),
            inputContainer: document.createElement('div')
        };
        const chat = { input, bubbles };
        const managers = {
            appMessagesManager: {
                cantForwardDeleteMids: vi.fn().mockResolvedValue({
                    cantForward: false,
                    cantDelete: false
                })
            }
        };
        const selection = new ChatSelection(chat, bubbles, input, managers);
        selection.attachListeners(root, new ListenerSetter());
        const drag = (...elements) => __awaiter(void 0, void 0, void 0, function* () {
            elements[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
            elements.forEach((element) => element.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })));
            document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
            yield flushPromises();
        });
        return { album, firstItem, secondItem, thirdItem, text, selection, drag };
    };
    it('selects album to text and deselects text to album', () => __awaiter(void 0, void 0, void 0, function* () {
        const { album, text, selection, drag } = createHarness();
        yield drag(album, text);
        expect(selection.getSelectedMids()).toEqual([101, 102, 103, 104]);
        yield drag(text, album);
        expect(selection.getSelectedMids()).toEqual([]);
    }));
    it('selects text to album and deselects album to text', () => __awaiter(void 0, void 0, void 0, function* () {
        const { album, text, selection, drag } = createHarness();
        yield drag(text, album);
        expect(selection.getSelectedMids()).toEqual([101, 102, 103, 104]);
        yield drag(album, text);
        expect(selection.getSelectedMids()).toEqual([]);
    }));
    it('does not select anything while the pointer stays inside one album', () => __awaiter(void 0, void 0, void 0, function* () {
        const { album, secondItem, thirdItem, selection, drag } = createHarness();
        yield drag(album, secondItem, thirdItem);
        expect(selection.getSelectedMids()).toEqual([]);
    }));
    it('selects the album only once the pointer leaves it', () => __awaiter(void 0, void 0, void 0, function* () {
        const { album, secondItem, text, selection, drag } = createHarness();
        yield drag(album, secondItem, text);
        expect(selection.getSelectedMids()).toEqual([101, 102, 103, 104]);
    }));
    it('keeps an item range granular when the pointer crosses the album itself', () => __awaiter(void 0, void 0, void 0, function* () {
        const { album, secondItem, thirdItem, text, selection, drag } = createHarness();
        selection.toggleByElement(text);
        yield flushPromises();
        yield drag(secondItem, album, thirdItem);
        expect(selection.getSelectedMids()).toEqual([102, 103, 104]);
    }));
});

describe('chat native text selection handoff', () => {
    afterEach(() => {
        window.getSelection().removeAllRanges();
        document.body.replaceChildren();
        document.body.className = '';
    });
    const createHarness = () => {
        const peerId = 1..toPeerId(false);
        const root = document.createElement('div');
        root.classList.add('bubbles-inner');
        const createBubble = (mid, top, value) => {
            const bubble = document.createElement('div');
            bubble.classList.add('bubble');
            bubble.dataset.mid = '' + mid;
            bubble.dataset.peerId = String(peerId);
            bubble.getBoundingClientRect = () => rect(top);
            const message = document.createElement('div');
            message.classList.add('message');
            message.append(value);
            bubble.append(message);
            root.append(bubble);
            return {bubble, message};
        };
        const first = createBubble(201, 100, 'first message text');
        const second = createBubble(202, 160, 'second message text');
        document.body.append(root);
        const bubbles = {
            getBubbleGroupedItems: (bubble) => Array.from(bubble.querySelectorAll('.grouped-item')),
            getRenderedHistory: () => [],
            skippedMids: new Set(),
            getBubble: vi.fn()
        };
        const input = {
            center: vi.fn().mockResolvedValue(undefined),
            chatInput: document.createElement('div'),
            inputContainer: document.createElement('div')
        };
        const chat = {input, bubbles};
        const managers = {
            appMessagesManager: {
                cantForwardDeleteMids: vi.fn().mockResolvedValue({
                    cantForward: false,
                    cantDelete: false
                })
            }
        };
        const selection = new ChatSelection(chat, bubbles, input, managers);
        selection.attachListeners(root, new ListenerSetter());
        return {first, second, root, selection};
    };
    const setTextSelection = (element, start, end) => {
        const textNode = element.firstChild;
        const range = document.createRange();
        range.setStart(textNode, start);
        range.setEnd(textNode, end);
        const nativeSelection = window.getSelection();
        nativeSelection.removeAllRanges();
        nativeSelection.addRange(range);
    };
    it('keeps partial text selection native and selects a complete message', async () => {
        const {first, selection} = createHarness();
        first.message.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
        setTextSelection(first.message, 0, 5);
        first.message.dispatchEvent(new MouseEvent('mousemove', {bubbles: true}));
        document.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
        expect(selection.getSelectedMids()).toEqual([]);
        expect(window.getSelection().toString()).toBe('first');

        const completeHarness = createHarness();
        completeHarness.first.message.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
        setTextSelection(completeHarness.first.message, 0, completeHarness.first.message.textContent.length);
        completeHarness.first.message.dispatchEvent(new MouseEvent('mousemove', {bubbles: true}));
        document.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
        await flushPromises();
        expect(completeHarness.selection.getSelectedMids()).toEqual([201]);
        expect(window.getSelection().toString()).toBe('');
    });
    it('converts a text drag crossing message boundaries into an inclusive range', async () => {
        const {first, second, selection} = createHarness();
        first.message.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
        setTextSelection(first.message, 0, first.message.textContent.length);
        second.message.dispatchEvent(new MouseEvent('mousemove', {bubbles: true}));
        document.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
        await flushPromises();
        expect(selection.getSelectedMids()).toEqual([201, 202]);
        expect(window.getSelection().toString()).toBe('');
    });

    it('selects an outgoing message when its complete text is selected', async() => {
        const {first, selection} = createHarness();
        first.bubble.classList.add('is-outgoing');
        first.message.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
        setTextSelection(first.message, 0, first.message.textContent.length);
        first.message.dispatchEvent(new MouseEvent('mousemove', {bubbles: true}));
        document.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
        await flushPromises();
        expect(selection.getSelectedMids()).toEqual([201]);
    });
});

describe('chat selection policy', () => {
    it('keeps service and invalid bubbles out while allowing outgoing messages', () => {
        const selectedMids = new Map();
        const bubble = document.createElement('div');
        bubble.classList.add('is-outgoing');
        expect(canSelectMessageBubble(bubble, selectedMids)).toBe(true);
        bubble.classList.add('service');
        expect(canSelectMessageBubble(bubble, selectedMids)).toBe(false);
    });
});
