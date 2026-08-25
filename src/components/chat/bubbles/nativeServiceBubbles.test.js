import {describe, expect, it, vi} from 'vitest';

vi.mock('@lib/lottie/lottieLoader', () => ({
  default: {loadAnimationAsAsset: vi.fn()}
}));
vi.mock('@components/wrappers/sticker', () => ({
  default: vi.fn()
}));

import {createPremiumGiftBubble} from './premiumGiftNative';
import {
  createNoForwardsRequestContent,
  createNoForwardsRequestReplyMarkup
} from './noForwardsRequestNative';

function createMiddleware() {
  const cleanups = [];
  return {
    middleware: {onClean: callback => cleanups.push(callback)},
    clean: () => cleanups.splice(0).forEach(callback => callback())
  };
}

describe('native service bubbles', () => {
  it('renders premium gift text and cleans its action', () => {
    const {clean, middleware} = createMiddleware();
    const onClick = vi.fn();
    const bubble = createPremiumGiftBubble({
      buttonCallback: onClick,
      buttonText: 'View',
      middleware,
      subtitle: 'Three months',
      title: 'Telegram Premium'
    });

    expect(bubble.textContent).toContain('Telegram Premium');
    expect(bubble.textContent).toContain('Three months');
    bubble.querySelector('button').click();
    expect(onClick).toHaveBeenCalledOnce();
    clean();
    bubble.querySelector('button').click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('renders the no-forwards explanation without a framework root', () => {
    const content = createNoForwardsRequestContent(document.createTextNode('Alice'));
    const host = document.createElement('div');
    host.append(content);

    expect(host.querySelector('.empty-bubble-placeholder-title')).not.toBeNull();
    expect(host.querySelectorAll('.empty-bubble-placeholder-list-item')).toHaveLength(3);
  });

  it('keeps no-forwards accept and reject actions explicit', () => {
    const toggleNoForwards = vi.fn();
    const {clean, middleware} = createMiddleware();
    const markup = createNoForwardsRequestReplyMarkup({
      chat: {managers: {appProfileManager: {toggleNoForwards}}},
      message: {mid: 42, peerId: 7},
      middleware
    });
    const buttons = markup.querySelectorAll('button');

    buttons[0].click();
    buttons[1].click();
    expect(toggleNoForwards.mock.calls).toEqual([[7, true, 42], [7, false, 42]]);
    clean();
    buttons[0].click();
    expect(toggleNoForwards).toHaveBeenCalledTimes(2);
  });
});
