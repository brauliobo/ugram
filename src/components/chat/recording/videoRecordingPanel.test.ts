import {afterEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {
  createVideoRecordingPanel,
  createVideoRecordingPanelModel,
  type VideoRecordingPanelHandle
} from './videoRecordingPanel';

describe('video recording panel model and controller', () => {
  let panel: VideoRecordingPanelHandle | undefined;

  afterEach(() => {
    panel?.destroy();
    panel = undefined;
    vi.useRealTimers();
  });

  it('keeps imperative state transitions in the Vue model', () => {
    const model = createVideoRecordingPanelModel();

    expect(model.getMode()).toBeUndefined();
    expect(model.getIsPlaying()).toBe(false);
    expect(model.state.progress).toBe(0);

    model.setPlaying(true);
    model.setMode('recording');
    model.setProgress(.5);

    expect(model.getMode()).toBe('recording');
    expect(model.getIsPlaying()).toBe(false);
    expect(model.state.progress).toBe(.5);

    model.setMode('paused');
    model.setPlaying(true);
    model.reset();

    expect(model.getMode()).toBeUndefined();
    expect(model.getIsPlaying()).toBe(false);
    expect(model.state.progress).toBe(0);
  });

  it('reveals on a first frame, keeps stale frames hidden, and releases the owned video after reset', async() => {
    vi.useFakeTimers();
    panel = createVideoRecordingPanel();
    panel.previewVideo.play = vi.fn(() => Promise.resolve());
    panel.previewVideo.load = vi.fn();
    Object.defineProperty(panel.previewVideo, 'requestVideoFrameCallback', {
      configurable: true,
      value: undefined
    });

    const firstStream = {} as MediaStream;
    panel.startLivePreview(firstStream);
    expect(panel.previewVideo.srcObject).toBe(firstStream);
    expect(panel.getMode()).toBeUndefined();

    panel.previewVideo.dispatchEvent(new Event('loadeddata'));
    await nextTick();
    expect(panel.getMode()).toBe('recording');
    expect(panel.element.classList).toContain('video-recording-stage--recording');

    panel.setProgress(.5);
    await nextTick();
    const circle = panel.element.querySelector('.progress-ring__circle') as SVGCircleElement;
    expect(Number(circle.style.strokeDashoffset)).toBeCloseTo(2 * Math.PI * 173 / 2, 5);

    panel.setPlaying(true);
    await nextTick();
    expect(panel.element.classList).toContain('video-recording-stage--playing');

    const secondStream = {} as MediaStream;
    panel.startLivePreview(secondStream);
    panel.reset();
    panel.previewVideo.dispatchEvent(new Event('loadeddata'));
    await nextTick();
    expect(panel.getMode()).toBeUndefined();
    expect(panel.previewVideo.srcObject).toBe(secondStream);

    vi.advanceTimersByTime(249);
    expect(panel.previewVideo.srcObject).toBe(secondStream);
    vi.advanceTimersByTime(1);
    expect(panel.previewVideo.srcObject).toBeNull();

    const thirdStream = {} as MediaStream;
    panel.startLivePreview(thirdStream);
    vi.advanceTimersByTime(799);
    expect(panel.getMode()).toBeUndefined();
    vi.advanceTimersByTime(1);
    await nextTick();
    expect(panel.getMode()).toBe('recording');
  });
});
