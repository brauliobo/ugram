import {describe, expect, it, vi} from 'vitest';
import {
  MEDIA_EDITOR_MOBILE_MAX_WIDTH,
  createMediaEditorController,
  deriveMediaEditorLayout,
  mediaEditorTabsOrder
} from './controller';

function createEventTarget() {
  const listeners = new Map();
  return {
    innerWidth: 800,
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type, listener) {
      if(listeners.get(type) === listener) listeners.delete(type);
    },
    dispatch(type, event = {}) {
      listeners.get(type)?.(event);
    },
    has(type) {
      return listeners.has(type);
    }
  };
}

function createFixture(overrides = {}) {
  const mediaState = {
    history: [],
    redoHistory: [],
    rotation: 0
  };
  const editorState = {
    currentTab: 'adjustments',
    selectedResizableLayer: {id: 1}
  };
  const onCancel = vi.fn();
  const onDone = vi.fn(async() => {});
  const controller = createMediaEditorController({
    canFinish: () => true,
    direction: 'ltr',
    editorState,
    mediaState,
    onCancel,
    onDone,
    viewportWidth: 1200,
    ...overrides
  });
  return {controller, editorState, mediaState, onCancel, onDone};
}

describe('framework-neutral media editor controller', () => {
  it('owns history movement and clears the selected layer', () => {
    const fixture = createFixture();
    fixture.mediaState.rotation = 90;
    fixture.mediaState.history.push({path: ['rotation'], oldValue: 0, newValue: 90});

    expect(fixture.controller.undo()).toBe(true);
    expect(fixture.mediaState.rotation).toBe(0);
    expect(fixture.mediaState.history).toEqual([]);
    expect(fixture.mediaState.redoHistory).toEqual([{path: ['rotation'], oldValue: 90, newValue: 0}]);
    expect(fixture.editorState.selectedResizableLayer).toBeUndefined();

    expect(fixture.controller.redo()).toBe(true);
    expect(fixture.mediaState.rotation).toBe(90);
    expect(fixture.controller.redo()).toBe(false);
  });

  it('serializes done and rejects done when finishing is unavailable', async() => {
    let resolveDone;
    const onDone = vi.fn(() => new Promise(resolve => resolveDone = resolve));
    let canFinish = true;
    const fixture = createFixture({canFinish: () => canFinish, onDone});

    const first = fixture.controller.done();
    expect(fixture.controller.getState().finishing).toBe(true);
    expect(await fixture.controller.done()).toBe(false);
    resolveDone();
    expect(await first).toBe(true);

    canFinish = false;
    fixture.controller.refresh();
    expect(await fixture.controller.done()).toBe(false);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('routes cancel, undo, redo, and done keyboard commands without stealing form input', async() => {
    const fixture = createFixture();
    fixture.mediaState.rotation = 90;
    fixture.mediaState.history.push({path: ['rotation'], oldValue: 0, newValue: 90});
    const preventDefault = vi.fn();

    expect(fixture.controller.handleKeydown({key: 'z', metaKey: true, preventDefault})).toBe(true);
    expect(fixture.controller.handleKeydown({key: 'y', ctrlKey: true, preventDefault})).toBe(true);
    expect(fixture.controller.handleKeydown({key: 'Escape', preventDefault})).toBe(true);
    expect(fixture.controller.handleKeydown({key: 'Enter', preventDefault})).toBe(true);
    expect(fixture.controller.handleKeydown({key: 'Enter', target: {tagName: 'INPUT'}, preventDefault})).toBe(false);

    expect(fixture.onCancel).toHaveBeenCalledOnce();
    expect(fixture.onDone).toHaveBeenCalledOnce();
    expect(preventDefault).toHaveBeenCalledTimes(4);
  });

  it('uses visual arrow order in LTR and RTL tablists', () => {
    const fixture = createFixture();
    const preventDefault = vi.fn();

    expect(mediaEditorTabsOrder).toEqual(['adjustments', 'crop', 'text', 'brush', 'stickers']);
    fixture.controller.handleTabKey({key: 'ArrowRight', preventDefault});
    expect(fixture.editorState.currentTab).toBe('crop');
    fixture.controller.setDirection('rtl');
    fixture.controller.handleTabKey({key: 'ArrowLeft', preventDefault});
    expect(fixture.editorState.currentTab).toBe('text');
    fixture.controller.handleTabKey({key: 'End', preventDefault});
    expect(fixture.editorState.currentTab).toBe('stickers');
    expect(fixture.controller.selectTab('unknown')).toBe(false);
  });

  it('tracks phone/tablet geometry and removes lifecycle listeners on dispose', () => {
    expect(MEDIA_EDITOR_MOBILE_MAX_WIDTH).toBe(800);
    expect(deriveMediaEditorLayout(800, 'rtl')).toEqual({
      direction: 'rtl',
      finishPlacement: 'topbar',
      mode: 'phone',
      toolbarPlacement: 'drawer'
    });
    expect(deriveMediaEditorLayout(801)).toMatchObject({
      finishPlacement: 'floating',
      mode: 'tablet',
      toolbarPlacement: 'side'
    });

    const fixture = createFixture();
    const keyboardTarget = createEventTarget();
    const viewportTarget = createEventTarget();
    fixture.controller.start({keyboardTarget, viewportTarget});
    expect(keyboardTarget.has('keydown')).toBe(true);
    expect(viewportTarget.has('resize')).toBe(true);
    expect(fixture.controller.getState().layout.mode).toBe('phone');

    viewportTarget.innerWidth = 801;
    viewportTarget.dispatch('resize');
    expect(fixture.controller.getState().layout.mode).toBe('tablet');

    fixture.controller.dispose();
    expect(keyboardTarget.has('keydown')).toBe(false);
    expect(viewportTarget.has('resize')).toBe(false);
    expect(fixture.controller.cancel()).toBe(false);
  });
});
