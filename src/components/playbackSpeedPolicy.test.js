import {describe, expect, it} from 'vitest';
import {
  formatPlaybackSpeed,
  getAdjacentPlaybackSpeed,
  normalizePlaybackSpeed,
  PLAYBACK_SPEED_DEFAULT,
  PLAYBACK_SPEEDS
} from './playbackSpeedPolicy';

describe('playback speed policy', () => {
  it('uses all exact tdesktop presets', () => {
    expect(PLAYBACK_SPEED_DEFAULT).toBe(1);
    expect(PLAYBACK_SPEEDS.map(({value}) => value)).toEqual([.5, 1, 1.2, 1.5, 1.7, 2]);
  });

  it.each([
    [.49, .5], [.5, .5], [.84, .8], [1.24, 1.2], [2.5, 2.5], [3, 2.5]
  ])('snaps and clamps %s to %s', (value, expected) => {
    expect(normalizePlaybackSpeed(value)).toBe(expected);
  });

  it('formats one decimal and steps through presets', () => {
    expect(formatPlaybackSpeed(1)).toBe('1.0x');
    expect(formatPlaybackSpeed(1.7)).toBe('1.7x');
    expect(getAdjacentPlaybackSpeed(1, 1)).toBe(1.2);
    expect(getAdjacentPlaybackSpeed(1.7, -1)).toBe(1.5);
    expect(getAdjacentPlaybackSpeed(.5, -1)).toBe(.5);
    expect(getAdjacentPlaybackSpeed(2, 1)).toBe(2);
  });
});
