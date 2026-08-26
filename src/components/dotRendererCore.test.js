import {describe, expect, it, vi} from 'vitest';
import DotRendererCore from '@components/dotRendererCore';

describe('dot renderer WebGL lifecycle', () => {
  it('degrades cleanly when WebGL2 is unavailable', async() => {
    const canvas = {
      getContext: vi.fn(() => null),
      width: 0,
      height: 0
    };
    const core = new DotRendererCore(canvas, {vertex: 'vertex', fragment: 'fragment'});

    core.resize(10, 10, 1, {particlesCount: 1});
    expect(await core.init()).toBe(false);
    expect(() => core.destroy()).not.toThrow();
    expect(canvas.getContext).toHaveBeenCalledWith('webgl2');
  });
});
