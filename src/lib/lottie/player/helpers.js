import {IS_ANDROID, IS_APPLE} from '@environment/userAgent';
import mediaSizes from '@helpers/mediaSizes';
import clamp from '@helpers/number/clamp';
import {LOTTIE_ITEM_DESTROYED} from '@lib/lottie/lottieMessagePort';

// doubleRaf cycles ensurePresented waits after the present ack before reporting the frame on screen
// (see ensurePresented). Empirically tuned against the no-blink e2e test.
export const PRESENT_PAINT_WAITS = 3;

export function isLottieTeardownError(error) {
  return error?.type === LOTTIE_ITEM_DESTROYED;
}

// Wall-clock frame advance matching tdesktop's Ui::AnimatedIcon / Lottie::Player:
// given elapsed intervals (`steps >= 1`), jump directly to the wall-clock target frame
// instead of stepping 1 frame per tick (which slows down animations whenever rendering
// or worker IPC exceeds 1000 / fps ms).
export function computeWallClockFrameAdvance({
  curFrame,
  minFrame,
  maxFrame,
  skipDelta,
  direction,
  loop,
  playedTimes = 0,
  steps = 1
}) {
  const forwards = direction === 1;
  const endBound = forwards ? maxFrame : minFrame;
  const startBound = forwards ? minFrame : maxFrame;
  const stepCount = Math.max(1, Math.floor(steps));
  const delta = Math.max(1, skipDelta || 1);
  const span = maxFrame - minFrame;
  if(span <= 0) {
    if(!loop) {
      return {frame: endBound, lapsCompleted: 1, ended: true};
    }
    if(typeof loop === 'number') {
      const lapsCompleted = Math.min(stepCount, Math.max(0, loop - playedTimes));
      return {frame: endBound, lapsCompleted, ended: (playedTimes + lapsCompleted) >= loop};
    }
    return {frame: endBound, lapsCompleted: stepCount, ended: false};
  }
  const stepsToBound = Math.max(0, Math.floor((forwards ? (maxFrame - curFrame) : (curFrame - minFrame)) / delta));
  const isFinalStep = (frame) => forwards ? (frame + delta) > maxFrame : (frame - delta) < minFrame;
  if(stepCount <= stepsToBound) {
    const frame = forwards ? curFrame + stepCount * delta : curFrame - stepCount * delta;
    if(isFinalStep(frame)) {
      if(!loop) {
        return {frame: endBound, lapsCompleted: 1, ended: true};
      }
      if(typeof loop === 'number' && (playedTimes + 1) >= loop) {
        return {frame: endBound, lapsCompleted: 1, ended: true};
      }
    }
    return {frame, lapsCompleted: 0, ended: false};
  }
  if(!loop) {
    return {frame: endBound, lapsCompleted: 1, ended: true};
  }
  const lapSteps = Math.floor(span / delta) + 1;
  const remaining = stepCount - stepsToBound - 1;
  const wraps = 1 + Math.floor(remaining / lapSteps);
  if(typeof loop === 'number' && (playedTimes + wraps) >= loop) {
    return {
      frame: endBound,
      lapsCompleted: Math.max(1, loop - playedTimes),
      ended: true
    };
  }
  const offset = (remaining % lapSteps) * delta;
  const frame = forwards ? startBound + offset : startBound - offset;
  if(typeof loop === 'number' && (playedTimes + wraps + 1) >= loop && isFinalStep(frame)) {
    return {
      frame: endBound,
      lapsCompleted: wraps + 1,
      ended: true
    };
  }
  return {frame, lapsCompleted: wraps, ended: false};
}

export function getLottiePixelRatio(width, height, needUpscale) {
  let pixelRatio = clamp(window.devicePixelRatio, 1, 2);
  if(pixelRatio > 1 && !needUpscale) {
    if(width > 90 && height > 90) {
      if(!IS_APPLE && mediaSizes.isMobile) {
        pixelRatio = 1;
      }
    } else if((width > 60 && height > 60) || IS_ANDROID) {
      pixelRatio = Math.max(1.5, pixelRatio - 1.5);
    }
  }
  return pixelRatio;
}
