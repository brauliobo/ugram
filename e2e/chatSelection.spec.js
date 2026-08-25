import {expect, initializeE2ELocale, test} from './fixtures';

test('hands text drags off to multi-message selection actions and cleans up', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await expect(page.locator('#page-chats')).toBeAttached();
  const result = await page.evaluate(async() => {
    const {default: ChatSelection} = await import('/src/components/chat/selection.js');
    const {ChatType} = await import('/src/components/chat/chatType.js');
    const {default: ListenerSetter} = await import('/src/helpers/listenerSetter.js');
    const root = document.createElement('div');
    root.className = 'bubbles-inner';
    root.dataset.testid = 'chat-selection-e2e';
    const makeBubble = (mid, top, value) => {
      const bubble = document.createElement('div');
      bubble.className = 'bubble';
      bubble.dataset.mid = `${mid}`;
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
    const third = makeBubble(103, 220, 'third message');
    const inputContainer = document.createElement('div');
    document.body.append(root, inputContainer);
    const bubbles = {
      getBubbleGroupedItems: () => [],
      getRenderedHistory: () => [],
      skippedMids: new Set(),
      getBubble: () => undefined
    };
    const input = {
      center: async() => undefined,
      chatInput: document.createElement('div'),
      inputContainer
    };
    const managers = {
      appMessagesManager: {
        cantForwardDeleteMids: async() => ({cantForward: false, cantDelete: false})
      }
    };
    const chat = {input, bubbles, peerId: 1, type: ChatType.Chat};
    const listenerSetter = new ListenerSetter();
    const selection = new ChatSelection(chat, bubbles, input, managers);
    selection.attachListeners(root, listenerSetter);
    const setRange = (message, end = message.textContent.length) => {
      const range = document.createRange();
      range.setStart(message.firstChild, 0);
      range.setEnd(message.firstChild, end);
      const nativeSelection = window.getSelection();
      nativeSelection.removeAllRanges();
      nativeSelection.addRange(range);
    };
    const settle = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    first.message.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
    setRange(first.message, 5);
    const partialDuringDrag = {
      mids: selection.getSelectedMids(),
      state: selection.getNativeTextSelectionState(first.message)
    };
    document.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    const partial = {mids: selection.getSelectedMids()};

    window.getSelection().removeAllRanges();
    first.message.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
    setRange(first.message);
    first.message.dispatchEvent(new MouseEvent('mousemove', {bubbles: true}));
    document.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    await settle();
    const wholeMessage = selection.getSelectedMids();
    selection.cancelSelection(true);
    await settle();

    first.message.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
    setRange(first.message);
    third.message.dispatchEvent(new MouseEvent('mousemove', {bubbles: true}));
    document.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    await settle();
    const messageRange = selection.getSelectedMids();
    const actionState = {
      count: inputContainer.querySelector('.selection-container-count')?.textContent,
      deleteDisabled: inputContainer.querySelector('.selection-container-delete')?.hasAttribute('disabled'),
      forwardDisabled: inputContainer.querySelector('.selection-container-forward')?.hasAttribute('disabled'),
      hasDelete: !!inputContainer.querySelector('.selection-container-delete'),
      hasForward: !!inputContainer.querySelector('.selection-container-forward')
    };

    selection.cleanup();
    listenerSetter.removeAll();
    await new Promise((resolve) => setTimeout(resolve, 250));
    root.remove();
    inputContainer.remove();
    window.getSelection().removeAllRanges();
    const cleanup = {
      bodyNoSelect: document.body.classList.contains('no-select'),
      harness: !!document.querySelector('[data-testid="chat-selection-e2e"]'),
      nativeText: window.getSelection().toString(),
      selectionPlate: !!document.querySelector('.selection-wrapper')
    };
    return {actionState, cleanup, messageRange, partial, partialDuringDrag, wholeMessage};
  });
  expect(result.partialDuringDrag).toEqual({mids: [], state: 'partial'});
  expect(result.partial).toEqual({mids: []});
  expect(result.wholeMessage).toEqual([101]);
  expect(result.messageRange).toEqual([101, 102, 103]);
  expect(result.actionState).toMatchObject({
    deleteDisabled: false,
    forwardDisabled: false,
    hasDelete: true,
    hasForward: true
  });
  expect(result.actionState.count).toContain('3');
  expect(result.cleanup).toEqual({bodyNoSelect: false, harness: false, nativeText: '', selectionPlate: false});
  expect(runtimeErrors).toEqual([]);
});
