import clamp from '@helpers/number/clamp';

export const PLAYBACK_SPEED_MIN = .5;
export const PLAYBACK_SPEED_MAX = 2.5;
export const PLAYBACK_SPEED_STEP = .1;
export const PLAYBACK_SPEED_DEFAULT = 1;
export const PLAYBACK_SPEEDS = [
  {value: .5, label: 'Slow'},
  {value: 1, label: 'Normal'},
  {value: 1.2, label: 'Medium'},
  {value: 1.5, label: 'Fast'},
  {value: 1.7, label: 'Very fast'},
  {value: 2, label: 'Super fast'}
];

export function normalizePlaybackSpeed(value) {
  return Math.round(clamp(value, PLAYBACK_SPEED_MIN, PLAYBACK_SPEED_MAX) * 10) / 10;
}

export function formatPlaybackSpeed(value) {
  return `${(Math.round(value * 10) / 10).toFixed(1)}x`;
}

export function getAdjacentPlaybackSpeed(value, amount) {
  const current = normalizePlaybackSpeed(value);
  const index = PLAYBACK_SPEEDS.reduce((closest, speed, speedIndex) => {
    return Math.abs(speed.value - current) < Math.abs(PLAYBACK_SPEEDS[closest].value - current) ? speedIndex : closest;
  }, 0);
  return PLAYBACK_SPEEDS[clamp(index + amount, 0, PLAYBACK_SPEEDS.length - 1)].value;
}
