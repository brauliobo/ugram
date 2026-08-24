import Icon from '@components/icon';
import {getElectronHelpers} from '@helpers/electronHelpers';

const WINDOW_ACTIONS = {
  close: 'close',
  minimize: 'minimize',
  maximize: 'toggleMaximize'
} as const;

const WINDOW_ACTION_ICONS: Record<keyof typeof WINDOW_ACTIONS, Icon> = {
  close: 'close',
  minimize: 'minus',
  maximize: 'expand'
};

const NON_DARWIN_WINDOW_ACTION_ORDER: Array<keyof typeof WINDOW_ACTIONS> = [
  'minimize',
  'maximize',
  'close'
];

export default function installElectronWindowShell() {
  const controls = getElectronHelpers()?.windowControls;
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
  controlsElement.dataset.ugramWindowPlatform = controls.platform;

  NON_DARWIN_WINDOW_ACTION_ORDER.forEach((action) => {
    const button = controlsElement.querySelector<HTMLButtonElement>(`[data-ugram-window-action="${action}"]`);
    if(button) {
      controlsElement.append(button);
    }
  });

  (Object.keys(WINDOW_ACTIONS) as Array<keyof typeof WINDOW_ACTIONS>).forEach((action) => {
    const button = controlsElement.querySelector<HTMLButtonElement>(`[data-ugram-window-action="${action}"]`);
    if(!button) {
      return;
    }

    button.replaceChildren(Icon(WINDOW_ACTION_ICONS[action]));
    button.addEventListener('click', () => controls[WINDOW_ACTIONS[action]]());
  });

  const dragRegion = controlsElement.parentElement?.querySelector<HTMLElement>('[data-ugram-window-drag-region]');
  dragRegion?.addEventListener('dblclick', () => controls.toggleMaximize());
  controlsElement.dataset.ugramShellReady = 'true';
  return true;
}
