import {describe, expect, it, vi} from 'vitest';

const {loadAnimationAsAsset} = vi.hoisted(() => ({loadAnimationAsAsset: vi.fn()}));
vi.mock('@lib/lottie/lottieLoader', () => ({default: {loadAnimationAsAsset}}));

import PasswordMonkey from '@components/monkeys/password';

describe('PasswordMonkey', () => {
  it('removes an animation that resolves after the owner was removed', async() => {
    let resolveAnimation;
    let resolveLoad;
    const loadPromise = new Promise((resolve) => {
      resolveLoad = resolve;
    });
    const animation = {
      addEventListener: vi.fn(),
      destroyed: false,
      loadPromise,
      remove: vi.fn()
    };
    loadAnimationAsAsset.mockReturnValue(new Promise((resolve) => {
      resolveAnimation = resolve;
    }));

    const monkey = new PasswordMonkey({helpers: {}}, 100);
    const loading = monkey.load();
    monkey.remove();
    resolveAnimation(animation);
    await Promise.resolve();
    expect(animation.remove).not.toHaveBeenCalled();
    resolveLoad();
    await loading;

    expect(animation.remove).toHaveBeenCalledOnce();
  });
});
