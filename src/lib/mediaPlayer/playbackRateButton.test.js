import EventListenerBase from '@helpers/eventListenerBase';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@environment/webpSupport', () => ({default: false}));
import {createPlaybackRateModel} from './playbackRateModel';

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

describe('video playback rate model', () => {
  it('supports every preset, Alt step actions, external params, and disposal', () => {
    const controller = new PlaybackController();
    const model = createPlaybackRateModel(controller);
    const listener = vi.fn();
    model.subscribe(listener);
    [.5, 1, 1.2, 1.5, 1.7, 2].forEach((rate) => {
      model.set(rate);
      expect(controller.playbackRate).toBe(rate);
    });
    model.change(-1);
    expect(controller.playbackRate).toBe(1.7);
    controller.playbackRate = 1.2;
    expect(model.getValue()).toBe(1.2);
    model.dispose();
    const calls = listener.mock.calls.length;
    controller.playbackRate = 2;
    expect(listener).toHaveBeenCalledTimes(calls);
    model.set(1.5);
    model.change(1);
    model.dispose();
    expect(controller.playbackRate).toBe(2);
  });
});
