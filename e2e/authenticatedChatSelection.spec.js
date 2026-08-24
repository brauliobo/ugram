import { expect, test } from './authenticatedFixtures';

test('converts whole-message text gestures into single and range selection', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    const result = await page.evaluate(async () => {
        const { default: ChatSelection } = await import('/src/components/chat/selection.js');
        const { default: ListenerSetter } = await import('/src/helpers/listenerSetter.js');
        const root = document.createElement('div');
        root.className = 'bubbles-inner';
        root.dataset.testid = 'chat-selection-e2e';
        const makeBubble = (mid, top, value) => {
            const bubble = document.createElement('div');
            bubble.className = 'bubble';
            bubble.dataset.mid = '' + mid;
            bubble.dataset.peerId = '1';
            bubble.getBoundingClientRect = () => ({top, bottom: top + 40, left: 0, right: 320, width: 320, height: 40});
            const message = document.createElement('div');
            message.className = 'message';
            message.textContent = value;
            bubble.append(message);
            root.append(bubble);
            return {bubble, message};
        };
        const first = makeBubble(101, 100, 'first message');
        const second = makeBubble(102, 160, 'second message');
        document.body.append(root);
        const bubbles = {
            getBubbleGroupedItems: () => [],
            getRenderedHistory: () => [],
            skippedMids: new Set(),
            getBubble: () => undefined
        };
        const input = {
            center: async () => undefined,
            chatInput: document.createElement('div'),
            inputContainer: document.createElement('div')
        };
        const managers = {
            appMessagesManager: {
                cantForwardDeleteMids: async () => ({cantForward: false, cantDelete: false})
            }
        };
        const selection = new ChatSelection({input, bubbles}, bubbles, input, managers);
        selection.attachListeners(root, new ListenerSetter());
        const setRange = (message) => {
            const range = document.createRange();
            range.selectNodeContents(message);
            const nativeSelection = window.getSelection();
            nativeSelection.removeAllRanges();
            nativeSelection.addRange(range);
        };
        first.message.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
        setRange(first.message);
        first.message.dispatchEvent(new MouseEvent('mousemove', {bubbles: true}));
        document.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
        const wholeMessage = selection.getSelectedMids();
        selection.cancelSelection(true);
        first.message.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
        setRange(first.message);
        second.message.dispatchEvent(new MouseEvent('mousemove', {bubbles: true}));
        document.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
        const messageRange = selection.getSelectedMids();
        root.remove();
        return {wholeMessage, messageRange, nativeText: window.getSelection().toString()};
    });
    expect(result.wholeMessage).toEqual([101]);
    expect(result.messageRange).toEqual([101, 102]);
    expect(result.nativeText).toBe('');
    expect(runtimeErrors).toEqual([]);
});
