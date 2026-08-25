import {describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  wrapPattern: vi.fn(() => Promise.resolve(document.createElement('canvas')))
}));

vi.mock('@components/wrappers/emojiPattern', () => ({default: mocks.wrapPattern}));

import {createStarGiftBackdrop} from './stargiftBackdropNative';

describe('native star-gift backdrop', () => {
  it('shares official pattern geometry without a framework owner', async() => {
    const middleware = () => true;
    const element = createStarGiftBackdrop({
      backdrop: {center_color: 0x334455, edge_color: 0x112233, pattern_color: 0x778899},
      canvasClass: 'gift-canvas',
      middleware,
      patternEmoji: {id: 7},
      small: true
    });

    await vi.waitFor(() => expect(element.querySelector('canvas')).not.toBeNull());
    expect(element.querySelector('canvas').classList.contains('gift-canvas')).toBe(true);
    expect(element.style.getPropertyValue('--stargift-backdrop-edge-color')).toBe('#112233');
    expect(mocks.wrapPattern).toHaveBeenCalledWith(expect.objectContaining({
      canvasHeight: 120,
      canvasWidth: 120,
      emojiSize: 24,
      middleware
    }));
  });
});
