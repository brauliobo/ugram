import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  createPlaybackSpeedMenu,
  formatPlaybackSpeed,
  normalizePlaybackSpeed,
  PLAYBACK_SPEEDS
} from './playbackSpeedMenu';

describe('playback speed menu', () => {
  let menu: ReturnType<typeof createPlaybackSpeedMenu> | undefined;

  afterEach(() => {
    menu?.dispose();
    menu = undefined;
  });

  it('exposes the tdesktop speed presets and selected state', () => {
    let value = 1.2;
    menu = createPlaybackSpeedMenu({
      getValue: () => value,
      onChange: (next) => value = next,
      onClose: () => {}
    });
    document.body.append(menu.element);
    menu.update();

    expect(PLAYBACK_SPEEDS.map((speed) => speed.value)).toEqual([.5, 1, 1.2, 1.5, 1.7, 2]);
    expect(menu.element.querySelector('[data-testid="playback-speed-current"]')?.textContent).toBe('1.2x');
    expect(menu.element.querySelector('[data-testid="playback-speed-option-1.2"]')?.getAttribute('aria-checked')).toBe('true');
    expect(menu.element.querySelectorAll('[role="menuitemradio"]')).toHaveLength(6);
  });

  it('applies slider values and closes after selecting a preset', () => {
    let value = 1;
    const onChange = vi.fn((next: number) => value = next);
    const onClose = vi.fn();
    menu = createPlaybackSpeedMenu({getValue: () => value, onChange, onClose});
    document.body.append(menu.element);
    menu.update();

    const slider = menu.element.querySelector<HTMLInputElement>('[data-testid="playback-speed-slider"]');
    slider.value = '1.7';
    slider.dispatchEvent(new Event('input', {bubbles: true}));
    expect(onChange).toHaveBeenCalledWith(1.7);

    menu.element.querySelector<HTMLButtonElement>('[data-testid="playback-speed-option-2"]')?.click();
    expect(onChange).toHaveBeenLastCalledWith(2);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports keyboard navigation and escape close', () => {
    const onClose = vi.fn();
    menu = createPlaybackSpeedMenu({getValue: () => 1, onChange: () => {}, onClose});
    document.body.append(menu.element);
    menu.update();

    const normal = menu.element.querySelector<HTMLButtonElement>('[data-testid="playback-speed-option-1"]');
    const medium = menu.element.querySelector<HTMLButtonElement>('[data-testid="playback-speed-option-1.2"]');
    normal.focus();
    normal.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
    expect(document.activeElement).toBe(medium);
    menu.element.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('normalizes slider display without changing the controller range', () => {
    expect(normalizePlaybackSpeed(.84)).toBe(.8);
    expect(normalizePlaybackSpeed(3)).toBe(2.5);
    expect(formatPlaybackSpeed(.2)).toBe('0.2x');
    expect(formatPlaybackSpeed(1.7)).toBe('1.7x');
  });
});
