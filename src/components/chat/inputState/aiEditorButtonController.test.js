import {createAiEditorButtonController} from './aiEditorButtonController';

function createHarness(options = {}) {
  const callbacks = new Map();
  const cleaned = [];
  const openComposerAiEditor = vi.fn();
  const observeResize = vi.fn((container, callback) => {
    callbacks.set(container, callback);
    return () => {
      cleaned.push(container);
      callbacks.delete(container);
    };
  });
  const inputField = {input: document.createElement('div')};
  const instance = {chat: {peerId: 42}};
  const onApply = vi.fn();
  const container = document.createElement('div');
  const controller = createAiEditorButtonController({
    instance,
    inputField,
    onApply,
    canSend: false,
    container,
    observeResize,
    openComposerAiEditor,
    shouldShowFromHeight: 100,
    ...options
  });

  return {
    callbacks,
    cleaned,
    container,
    controller,
    inputField,
    instance,
    observeResize,
    onApply,
    openComposerAiEditor
  };
}

describe('inputFieldMessage AI editor button controller', () => {
  it('reacts to resize, threshold and forced visibility changes', () => {
    const harness = createHarness();
    const snapshots = [];
    harness.controller.subscribe((snapshot) => snapshots.push(snapshot));

    harness.callbacks.get(harness.container)({contentRect: {height: 99}});
    expect(snapshots.at(-1).visible).toBe(false);
    harness.callbacks.get(harness.container)({contentRect: {height: 100}});
    expect(snapshots.at(-1).visible).toBe(true);

    harness.controller.setVisibility({shouldShowFromHeight: 120});
    expect(snapshots.at(-1)).toMatchObject({shouldShowFromHeight: 120, visible: false});
    harness.callbacks.get(harness.container)({contentRect: {height: 120}});
    expect(snapshots.at(-1).visible).toBe(true);
    harness.controller.setVisibility({forceHidden: true});
    expect(snapshots.at(-1)).toMatchObject({forceHidden: true, visible: false});
  });

  it('moves resize ownership between containers and cleans it on dispose', () => {
    const harness = createHarness();
    const nextContainer = document.createElement('div');

    harness.controller.setContainer(nextContainer);
    expect(harness.cleaned).toEqual([harness.container]);
    expect(harness.callbacks.has(harness.container)).toBe(false);
    expect(harness.callbacks.has(nextContainer)).toBe(true);

    harness.controller.dispose();
    expect(harness.cleaned).toEqual([harness.container, nextContainer]);
    expect(harness.callbacks.size).toBe(0);
  });

  it('opens the public composer AI editor contract without reshaping it', () => {
    const harness = createHarness();

    harness.controller.open();

    expect(harness.openComposerAiEditor).toHaveBeenCalledWith({
      instance: harness.instance,
      inputField: harness.inputField,
      onApply: harness.onApply,
      canSend: false
    });
  });
});
