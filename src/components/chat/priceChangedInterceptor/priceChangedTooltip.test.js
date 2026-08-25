import {describe, expect, it, vi} from 'vitest';

const tooltip = vi.hoisted(() => vi.fn(() => ({close: vi.fn()})));

vi.mock('@components/tooltip', () => ({default: tooltip}));
vi.mock('@lib/langPack', () => ({i18n: (key, args) => `${key}:${args?.join('|') || ''}`}));

import showPriceChangedTooltip from './priceChangedTooltip';

describe('price-change tooltip boundary', () => {
  it('uses the native tooltip lifecycle and keeps resend explicit', () => {
    const container = document.createElement('div');
    const onResend = vi.fn();
    const result = showPriceChangedTooltip({
      chat: {bubbles: {container}},
      starsAmount: 12,
      onResend
    });

    const options = tooltip.mock.calls[0][0];
    expect(options.element).toBe(container);
    expect(options.container).toBe(container);
    expect(options.relative).toBe(true);
    expect(options.rightElement).toHaveProperty('type', 'button');
    expect(options.rightElement.textContent).toContain('Resend');
    options.rightElement.click();
    expect(onResend).toHaveBeenCalledTimes(1);
    expect(result.close).toBeTypeOf('function');
  });
});
