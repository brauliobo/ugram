import appMediaPlaybackController from '@components/appMediaPlaybackController';
import {bindActiveWindowListener} from '@helpers/appWindow';
import clamp from '@helpers/number/clamp';
import {IS_MOBILE} from '@environment/userAgent';
import {mountVue} from '@/vue';
import SpeedDragHandler from '@/vue/media/SpeedDragHandler.vue';

export const SPEED_DRAG_HOLD_MS = 200;
export const SPEED_DRAG_MIN = .2;
export const SPEED_DRAG_MAX = 5;
const SPEED_PER_PX = 1 / 100;
const SPEED_MULTIPLIER_WHEN_BELOW_ONE = .2;

function speedFromOffset(startSpeed, offset) {
  const changed = offset * SPEED_PER_PX;
  if(startSpeed < 1) {
    const borrowed = Math.min((1 - startSpeed) / SPEED_MULTIPLIER_WHEN_BELOW_ONE, changed);
    return startSpeed + borrowed * SPEED_MULTIPLIER_WHEN_BELOW_ONE + Math.max(0, changed - borrowed);
  }
  if(startSpeed + changed < 1) {
    return 1 - (1 - startSpeed - changed) * SPEED_MULTIPLIER_WHEN_BELOW_ONE;
  }
  return startSpeed + changed;
}

export function createSpeedDragModel(options) {
  const controller = options.controller || appMediaPlaybackController;
  const isMobile = options.isMobile === undefined ? IS_MOBILE : options.isMobile;
  let state = {active: false, hideTip: true, speed: controller.playbackRate, x: 0, y: 0};
  let initialPosition;
  let initialSpeed;
  let startSpeed;
  let showTimer;
  let datasetTimer;
  let disposed = false;
  const listeners = new Set();
  const update = (patch) => {
    if(disposed) return;
    state = {...state, ...patch};
    listeners.forEach((listener) => listener(state));
  };
  const show = () => {
    if(!initialPosition) return;
    const rect = options.video.getBoundingClientRect();
    startSpeed = isMobile ? initialSpeed * 2 : initialSpeed === 1 ? 2 : initialSpeed;
    controller.playbackRate = clamp(startSpeed, SPEED_DRAG_MIN, SPEED_DRAG_MAX);
    options.onShowSpeed?.();
    options.video.dataset.startedChangingSpeed = 'true';
    options.video.dataset.wasChangingSpeed = 'true';
    datasetTimer = window.setTimeout(() => delete options.video.dataset.startedChangingSpeed, 100);
    update({
      active: true,
      hideTip: isMobile,
      speed: controller.playbackRate,
      x: initialPosition[0] - rect.left,
      y: initialPosition[1] - rect.top
    });
  };
  const finish = () => {
    if(!initialPosition) return;
    window.clearTimeout(showTimer);
    const wasActive = state.active;
    initialPosition = undefined;
    if(wasActive) {
      controller.playbackRate = initialSpeed;
      options.onHideSpeed?.();
      update({active: false, hideTip: true, speed: initialSpeed, x: 0, y: 0});
      datasetTimer = window.setTimeout(() => delete options.video.dataset.wasChangingSpeed, 100);
    }
  };
  const onPointerDown = (event) => {
    if(options.video.paused || event.button > 0) return;
    initialPosition = [event.clientX, event.clientY];
    initialSpeed = controller.playbackRate;
    startSpeed = initialSpeed;
    showTimer = window.setTimeout(show, SPEED_DRAG_HOLD_MS);
  };
  const onPointerMove = (event) => {
    if(!initialPosition || !state.active || isMobile) return;
    const moveX = event.clientX - initialPosition[0];
    const speed = clamp(speedFromOffset(startSpeed, moveX), SPEED_DRAG_MIN, SPEED_DRAG_MAX);
    controller.playbackRate = speed;
    update({speed, hideTip: state.hideTip || Math.hypot(moveX, event.clientY - initialPosition[1]) > 2});
  };
  const onPlaybackParams = () => update({speed: controller.playbackRate});
  options.video.addEventListener('pointerdown', onPointerDown);
  controller.addEventListener('playbackParams', onPlaybackParams);
  const disposeMove = bindActiveWindowListener((activeWindow) => activeWindow, 'pointermove', onPointerMove);
  const disposeUp = bindActiveWindowListener((activeWindow) => activeWindow, 'pointerup', finish);
  const disposeCancel = bindActiveWindowListener((activeWindow) => activeWindow, 'pointercancel', finish);
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    isChangingSpeed: () => state.active,
    cancel: finish,
    dispose() {
      if(disposed) return;
      finish();
      disposed = true;
      window.clearTimeout(showTimer);
      window.clearTimeout(datasetTimer);
      delete options.video.dataset.startedChangingSpeed;
      delete options.video.dataset.wasChangingSpeed;
      options.video.removeEventListener('pointerdown', onPointerDown);
      controller.removeEventListener('playbackParams', onPlaybackParams);
      disposeMove();
      disposeUp();
      disposeCancel();
      listeners.clear();
    }
  };
}

export function createSpeedDragHandler(props) {
  const element = document.createElement('div');
  const model = createSpeedDragModel(props);
  const mount = mountVue({component: SpeedDragHandler, target: element, props: {model}});
  return {
    element,
    controls: {isChangingSpeed: model.isChangingSpeed},
    dispose() {
      mount.unmount();
      model.dispose();
      element.remove();
    }
  };
}
