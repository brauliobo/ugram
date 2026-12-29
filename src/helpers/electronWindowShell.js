import Icon from '@components/icon';
import {getPlatformWindow} from '@/ugram/platform';

const WINDOW_ACTIONS = {
  close: 'close',
  minimize: 'minimize',
  maximize: 'toggleMaximize'
};

const WINDOW_ACTION_ICONS = {
  close: 'close',
  minimize: 'minus',
  maximize: 'expand'
};

const NON_DARWIN_WINDOW_ACTION_ORDER = [
  'minimize',
  'maximize',
  'close'
];

export function installPlatformWindowShell() {
  const controls = getPlatformWindow();
  if(!controls?.isCustomWindow) {
    return false;
  }
  const controlsElement = document.getElementById('ugram-window-controls');
  if(!(controlsElement instanceof HTMLElement)) {
    return false;
  }
  if(controlsElement.dataset.ugramShellReady === 'true') {
    return true;
  }
  controlsElement.hidden = false;
  document.documentElement.classList.add('is-ugram-electron-custom-shell');
  controlsElement.dataset.ugramWindowPlatform = controls.platform || controls.os;
  NON_DARWIN_WINDOW_ACTION_ORDER.forEach((action) => {
    const button = controlsElement.querySelector(`[data-ugram-window-action="${action}"]`);
    if(button) {
      controlsElement.append(button);
    }
  });
  Object.keys(WINDOW_ACTIONS).forEach((action) => {
    const button = controlsElement.querySelector(`[data-ugram-window-action="${action}"]`);
    if(!button) {
      return;
    }
    button.replaceChildren(Icon(WINDOW_ACTION_ICONS[action]));
    button.addEventListener('click', () => controls[WINDOW_ACTIONS[action]]?.());
  });
  const dragRegion = controlsElement.parentElement?.querySelector('[data-ugram-window-drag-region]');
  dragRegion?.addEventListener('dblclick', () => controls.toggleMaximize?.());
  controlsElement.dataset.ugramShellReady = 'true';
  return true;
}

export default installPlatformWindowShell;
