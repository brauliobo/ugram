import {describe, expect, it, vi} from 'vitest';

const context = {};

vi.mock('@appManagers/constants', () => ({SEND_PAID_WITH_STARS_DELAY: 10000}));
vi.mock('@lib/langPack', () => ({
  default: {
    IntlElement: class {
      constructor() {
        this.element = document.createElement('span');
      }
      compareAndUpdate() {}
    }
  },
  i18n: key => document.createTextNode(key)
}));
vi.mock('@helpers/eachSecond', () => ({default: callback => {
  context.tick = callback;
  context.disposeTimer = vi.fn();
  return context.disposeTimer;
}}));
vi.mock('@helpers/animation', () => ({animate: callback => {
  context.animate = callback;
}}));
vi.mock('@components/animatedCounter', () => ({
  AnimatedCounter: class {
    constructor() {
      this.container = document.createElement('span');
    }
    setCount(value) {
      this.value = value;
    }
    destroy() {
      context.destroyed = true;
    }
  }
}));
vi.mock('@components/chat/chatToast', () => ({default: options => {
  context.options = options;
  context.hide = vi.fn();
  return {hide: context.hide};
}}));

import showUndoablePaidTooltip from './undoablePaidTooltip';

describe('undoable paid chat toast', () => {
  it('renders the undo action natively and cleans timers/counters on hide', () => {
    const onUndo = vi.fn();
    const sendTime = Date.now() + 10000;
    showUndoablePaidTooltip({
      titleKey: 'title',
      subtitleKey: 'subtitle',
      titleCount: () => 2,
      subtitleCount: () => 3,
      sendTime: () => sendTime,
      onUndo
    });

    expect(context.options.rightElement.className).toBe('tooltip-undo');
    context.options.rightElement.click();
    expect(onUndo).toHaveBeenCalledOnce();
    expect(context.tick()).toBe(true);
    expect(context.animate()).toBe(true);
    context.options.onHide();
    expect(context.disposeTimer).toHaveBeenCalledOnce();
    expect(context.destroyed).toBe(true);
    expect(context.animate()).toBe(false);
  });
});
