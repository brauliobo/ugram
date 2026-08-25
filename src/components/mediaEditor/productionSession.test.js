import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createMediaEditorProductionSession} from '@components/mediaEditor/productionSession';

const finalResult = vi.fn();
vi.mock('@helpers/schedulers', () => ({doubleRaf: vi.fn(async() => {})}));
vi.mock('@helpers/objectUrl', () => ({
  ObjectURLScope: class {create() { return 'blob:owned'; } dispose() {}},
  pinObjectURL: () => () => {}
}));
vi.mock('@environment/webpSupport', () => ({default: true}));
vi.mock('@lib/apiManagerProxy', () => ({default: {}}));

function createFixture(overrides = {}) {
  const navigationCleanup = vi.fn();
  const services = {
    confirmDiscard: vi.fn(async() => {}),
    direction: overrides.direction || 'ltr',
    labels: {title: 'Edit'},
    navigation: {push: vi.fn(() => navigationCleanup)},
    overlay: {setActive: vi.fn()},
    stickers: {
      loadGroup: vi.fn(async() => []),
      loadRecent: vi.fn(async() => []),
      loadSet: vi.fn(async() => ({documents: []})),
      loadSets: vi.fn(async() => ({sets: []})),
      manager: {},
      search: vi.fn(async() => [])
    }
  };
  const props = {
    canFinishWithoutChanges: true,
    createFinalResult: finalResult,
    getMediaBlob: vi.fn(async() => new Blob()),
    managers: {},
    mediaSrc: 'blob:source',
    mediaType: 'image',
    onCanvasReady: vi.fn(async() => {}),
    onClose: vi.fn(),
    onEditFinish: vi.fn(),
    onImageRendered: vi.fn(),
    ...overrides
  };
  const session = createMediaEditorProductionSession(props, services);
  return {navigationCleanup, props, services, session};
}

beforeEach(() => {
  vi.useFakeTimers();
  finalResult.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('media editor production session', () => {
  it('owns navigation, overlay, completion, and repeated disposal exactly once', async() => {
    const result = {isVideo: false};
    finalResult.mockResolvedValue(result);
    const {navigationCleanup, props, services, session} = createFixture();
    const overlay = document.createElement('div');
    overlay.focus = vi.fn();

    await session.start(overlay);
    await session.start(overlay);
    expect(services.navigation.push).toHaveBeenCalledOnce();
    expect(services.overlay.setActive).toHaveBeenCalledWith(true);
    expect(overlay.focus).toHaveBeenCalledOnce();

    await session.chromeController.done();
    expect(props.onEditFinish).toHaveBeenCalledWith(result);
    expect(services.overlay.setActive).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(props.onClose).toHaveBeenCalledWith(false);

    session.dispose();
    session.dispose();
    expect(navigationCleanup).toHaveBeenCalledOnce();
    expect(services.overlay.setActive).toHaveBeenCalledTimes(2);
  });

  it('keeps export failures in-session and clears resources on unmount', async() => {
    const error = new Error('encode failed');
    finalResult.mockRejectedValue(error);
    const {props, session} = createFixture();
    const states = [];
    const unsubscribe = session.subscribe(state => states.push(state));

    await session.chromeController.done();
    expect(states.at(-1)).toMatchObject({error, progress: undefined});
    expect(props.onClose).not.toHaveBeenCalled();
    expect(props.onEditFinish).not.toHaveBeenCalled();

    unsubscribe();
    session.dispose();
  });

  it('preserves RTL tab navigation and does not confirm an unchanged cancel', () => {
    const {services, session} = createFixture({canFinishWithoutChanges: false, direction: 'rtl'});
    const event = new KeyboardEvent('keydown', {key: 'ArrowRight'});

    session.chromeController.handleTabKey(event);
    expect(session.chromeController.getState().currentTab).toBe('adjustments');
    session.chromeController.cancel();
    expect(services.confirmDiscard).not.toHaveBeenCalled();
    session.dispose();
  });
});
