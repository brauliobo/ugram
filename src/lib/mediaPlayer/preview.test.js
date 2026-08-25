import {describe, expect, it, vi} from 'vitest';
import {createPreviewModel} from './previewModel';

describe('media preview model', () => {
  it('publishes storyboard visibility/time and cleans listeners', () => {
    const storyboard = {frames: [], frameWidth: 10, frameHeight: 10};
    const model = createPreviewModel(storyboard);
    const listener = vi.fn();
    model.subscribe(listener);
    model.setVisible(true);
    model.setTime(42);
    expect(model.getState()).toEqual({storyboard, visible: true, time: 42});
    model.dispose();
    model.setTime(50);
    model.setVisible(false);
    model.dispose();
    expect(listener).toHaveBeenCalledTimes(3);
    expect(model.getState()).toEqual({storyboard, visible: true, time: 42});
  });
});
