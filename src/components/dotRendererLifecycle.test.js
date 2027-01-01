import {afterEach, describe, expect, it, vi} from 'vitest';
import DotRenderer from '@components/dotRenderer';

function createSpoilerTarget() {
  const element = document.createElement('span');
  const canvas = document.createElement('canvas');
  canvas.className = 'bluff-spoiler-canvas';
  element.append(canvas);
  return {element, canvas};
}

describe('bluff spoiler renderer lifecycle', () => {
  afterEach(() => vi.restoreAllMocks());

  it('handles worker teardown during target attachment', () => {
    const target = {
      dpr: 1,
      overlay: {update: vi.fn()},
      readyResult: undefined
    };
    vi.spyOn(DotRenderer, 'attachTextSpoilerOverlay').mockImplementation(({onDestroy}) => {
      onDestroy();
      return target;
    });
    vi.spyOn(DotRenderer, 'getBluffTextSpoilerState').mockReturnValue(undefined);
    vi.spyOn(DotRenderer, 'watchInlineSpoiler').mockReturnValue(vi.fn());

    const {element, canvas} = createSpoilerTarget();
    expect(() => DotRenderer.attachBluffTextSpoilerTargetWithWorker(element, canvas)).not.toThrow();
  });

  it('handles main-thread teardown during target attachment', () => {
    const context = {clearRect: vi.fn(), drawImage: vi.fn()};
    const target = {
      dpr: 1,
      readyResult: undefined,
      sourceCanvas: document.createElement('canvas')
    };
    vi.spyOn(DotRenderer, 'attachTextSpoilerTarget').mockImplementation(({onDestroy}) => {
      onDestroy();
      return target;
    });
    vi.spyOn(DotRenderer, 'getBluffTextSpoilerState').mockReturnValue(undefined);
    vi.spyOn(DotRenderer, 'watchInlineSpoiler').mockReturnValue(vi.fn());

    const {element, canvas} = createSpoilerTarget();
    vi.spyOn(canvas, 'getContext').mockReturnValue(context);
    expect(() => DotRenderer.attachBluffTextSpoilerTargetOnMain(element, canvas)).not.toThrow();
  });
});
