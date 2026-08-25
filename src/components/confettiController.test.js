import {describe, expect, it, vi} from 'vitest';
import {createConfettiController} from './confettiController';

function createCanvas() {
  const context = {
    arc: vi.fn(),
    arcTo: vi.fn(),
    beginPath: vi.fn(),
    clearRect: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    lineTo: vi.fn(),
    moveTo: vi.fn(),
    restore: vi.fn(),
    rotate: vi.fn(),
    save: vi.fn(),
    scale: vi.fn(),
    setTransform: vi.fn(),
    translate: vi.fn()
  };
  return {canvas: {getContext: () => context}, context};
}

describe('neutral confetti controller', () => {
  it('sizes, animates, clears and disposes without a framework owner', () => {
    const {canvas, context} = createCanvas();
    const frames = [];
    const cancelFrame = vi.fn();
    const controller = createConfettiController({
      cancelFrame,
      canvas,
      devicePixelRatio: () => 2,
      getBounds: () => ({height: 80, width: 120}),
      requestFrame: callback => {
        frames.push(callback);
        return frames.length;
      }
    });

    const clear = controller.create({count: 2, mode: 'poppers'});
    expect(canvas.width).toBe(240);
    expect(canvas.height).toBe(160);
    expect(frames).toHaveLength(1);

    frames.shift()(16);
    expect(context.clearRect).toHaveBeenCalled();
    expect(context.fill).toHaveBeenCalledTimes(2);

    clear();
    controller.dispose();
    expect(cancelFrame).toHaveBeenCalled();
  });
});
