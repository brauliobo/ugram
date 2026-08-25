import EventListenerBase from '@helpers/eventListenerBase';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@environment/webpSupport', () => ({default: false}));
vi.mock('@components/appMediaPlaybackController', () => ({default: {}}));
vi.mock('@helpers/appWindow', async(importOriginal) => {
  const actual = await importOriginal();
  return {...actual, bindActiveWindowListener: (_getTarget, event, listener) => {
    window.addEventListener(event, listener);
    return () => window.removeEventListener(event, listener);
  }};
});

import {createSpeedDragModel, SPEED_DRAG_HOLD_MS, SPEED_DRAG_MAX, SPEED_DRAG_MIN} from './speedDragModel';

class PlaybackController extends EventListenerBase {
  constructor() {
    super();
    this.value = 1;
  }
  get playbackRate() {
    return this.value;
  }
  set playbackRate(value) {
    this.value = value;
    this.dispatchEvent('playbackParams');
  }
}

describe('hold and drag playback speed', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  function setup() {
    const video = document.createElement('video');
    Object.defineProperty(video, 'paused', {configurable: true, value: false});
    video.getBoundingClientRect = () => ({left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300});
    const controller = new PlaybackController();
    const onShowSpeed = vi.fn();
    const onHideSpeed = vi.fn();
    const model = createSpeedDragModel({video, controller, isMobile: false, onShowSpeed, onHideSpeed});
    return {video, controller, model, onShowSpeed, onHideSpeed};
  }

  it('boosts after exactly 200ms, clamps horizontal drag, and restores on release', () => {
    const data = setup();
    data.video.dispatchEvent(new MouseEvent('pointerdown', {clientX: 100, clientY: 100}));
    vi.advanceTimersByTime(SPEED_DRAG_HOLD_MS - 1);
    expect(data.controller.playbackRate).toBe(1);
    vi.advanceTimersByTime(1);
    expect(data.controller.playbackRate).toBe(2);
    expect(data.model.isChangingSpeed()).toBe(true);
    window.dispatchEvent(new MouseEvent('pointermove', {clientX: 1000, clientY: 100}));
    expect(data.controller.playbackRate).toBe(SPEED_DRAG_MAX);
    window.dispatchEvent(new MouseEvent('pointermove', {clientX: -1000, clientY: 100}));
    expect(data.controller.playbackRate).toBe(SPEED_DRAG_MIN);
    window.dispatchEvent(new Event('pointerup'));
    expect(data.controller.playbackRate).toBe(1);
    expect(data.model.isChangingSpeed()).toBe(false);
    expect(data.onShowSpeed).toHaveBeenCalledOnce();
    expect(data.onHideSpeed).toHaveBeenCalledOnce();
    data.model.dispose();
  });

  it.each(['pointercancel', 'dispose'])('restores the original speed on %s', (action) => {
    const data = setup();
    data.controller.playbackRate = 1.7;
    data.video.dispatchEvent(new MouseEvent('pointerdown', {clientX: 20, clientY: 20}));
    vi.advanceTimersByTime(SPEED_DRAG_HOLD_MS);
    window.dispatchEvent(new MouseEvent('pointermove', {clientX: 120, clientY: 20}));
    expect(data.controller.playbackRate).not.toBe(1.7);
    if(action === 'dispose') data.model.dispose();
    else window.dispatchEvent(new Event(action));
    expect(data.controller.playbackRate).toBe(1.7);
    expect(data.video.dataset.wasChangingSpeed).toBe(action === 'dispose' ? undefined : 'true');
    if(action !== 'dispose') data.model.dispose();
  });

  it('ignores overlapping presses and removes pending timers and datasets on repeated disposal', () => {
    const data = setup();
    data.video.dispatchEvent(new MouseEvent('pointerdown', {clientX: 20, clientY: 20}));
    data.video.dispatchEvent(new MouseEvent('pointerdown', {clientX: 200, clientY: 200}));
    data.model.dispose();
    data.model.dispose();
    vi.advanceTimersByTime(SPEED_DRAG_HOLD_MS + 100);

    expect(data.controller.playbackRate).toBe(1);
    expect(data.onShowSpeed).not.toHaveBeenCalled();
    expect(data.video.dataset.startedChangingSpeed).toBeUndefined();
    expect(data.video.dataset.wasChangingSpeed).toBeUndefined();
  });
});
