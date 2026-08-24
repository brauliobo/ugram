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

  const titlebar = document.getElementById('ugram-window-titlebar');
  if(!(titlebar instanceof HTMLElement)) {
    return false;
  }

  if(titlebar.dataset.ugramShellReady === 'true') {
    return true;
  }

  titlebar.hidden = false;
  document.documentElement.classList.add('is-ugram-electron-custom-shell');
  titlebar.dataset.ugramWindowPlatform = controls.platform;

  const controlsContainer = titlebar.querySelector<HTMLElement>('.ugram-window-titlebar__controls');
  NON_DARWIN_WINDOW_ACTION_ORDER.forEach((action) => {
    const button = titlebar.querySelector<HTMLButtonElement>(`[data-ugram-window-action="${action}"]`);
    if(button) {
      controlsContainer?.append(button);
    }
  });

  (Object.keys(WINDOW_ACTIONS) as Array<keyof typeof WINDOW_ACTIONS>).forEach((action) => {
    const button = titlebar.querySelector<HTMLButtonElement>(`[data-ugram-window-action="${action}"]`);
    if(!button) {
      return;
    }

    button.replaceChildren(Icon(WINDOW_ACTION_ICONS[action]));
    button.addEventListener('click', () => controls[WINDOW_ACTIONS[action]]());
  });

  const dragRegion = titlebar.querySelector<HTMLElement>('[data-ugram-window-drag-region]');
  dragRegion?.addEventListener('dblclick', () => controls.toggleMaximize());
  titlebar.dataset.ugramShellReady = 'true';
  return true;
}
