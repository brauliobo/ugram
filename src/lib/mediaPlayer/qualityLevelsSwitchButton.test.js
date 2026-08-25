import {describe, expect, it, vi} from 'vitest';
import {hlsInstancesByVideo} from '@lib/hls/hlsInstancesByVideo';
import {createQualityLevelsModel} from './qualityLevelsSwitchButton';

describe('quality levels model', () => {
  it('loads auto/fixed options, picks bitrate for bandwidth, and disposes', async() => {
    const video = document.createElement('video');
    const levels = [
      {height: 1080, bitrate: 1000},
      {height: 1080, bitrate: 3000},
      {height: 720, bitrate: 700}
    ];
    const hls = {levels, bandwidthEstimate: 2500, currentLevel: -1};
    hlsInstancesByVideo.set(video, hls);
    const model = createQualityLevelsModel(video);
    const listener = vi.fn();
    model.subscribe(listener);
    await model.load();
    expect(model.getState()).toMatchObject({loading: false, selectedHeight: undefined});
    expect(model.getState().options.map(({id}) => id)).toEqual(['auto', 1080, 720]);
    expect(listener.mock.calls.some(([state]) => state.loading)).toBe(true);
    model.select(model.getState().options[1]);
    expect(hls.currentLevel).toBe(0);
    expect(model.getState().selectedHeight).toBe(1080);
    model.select(model.getState().options[0]);
    expect(hls.currentLevel).toBe(-1);
    model.dispose();
    model.select({id: 720, levels: [levels[2]]});
    expect(hls.currentLevel).toBe(-1);
  });
});
