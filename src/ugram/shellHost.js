import '@/scss/components/_tokens.scss';
import '@/ugram/scss/multimodal.scss';
import {getElectronWindowControls} from '@/ugram/multimodal/constants';
import {initMultiModalShell} from '@/ugram/multimodal/shellBar';

const SVG_NS = 'http://www.w3.org/2000/svg';
const THEME_HINT_KEY = 'ugram_theme_hint';

function applyThemeHint() {
  try {
    const raw = localStorage.getItem(THEME_HINT_KEY);
    const hint = raw ? JSON.parse(raw) : null;
    const isNight = hint && typeof hint.isNight === 'boolean'
      ? hint.isNight
      : Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const root = document.documentElement;
    root.classList.toggle('night', Boolean(isNight));

    const bg = (hint && hint.backgroundColor) || (isNight ? '#181818' : '#ffffff');
    const surface = (hint && hint.surfaceColor) || (isNight ? '#212121' : '#ffffff');
    root.style.backgroundColor = bg;
    root.style.setProperty('--background-color', bg);
    root.style.setProperty('--surface-color', surface);

    const schemeMeta = document.querySelector('meta[name="color-scheme"]');
    if(schemeMeta) {
      schemeMeta.setAttribute('content', isNight ? 'dark' : 'light');
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if(themeMeta) {
      themeMeta.setAttribute('content', surface);
    }
  } catch(err) {
    // Ignore storage access failures
  }
}

function createControlSvg(pathD) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', pathD);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.35');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  return svg;
}

function mountShellWindowControls() {
  const controls = getElectronWindowControls();
  if(!controls?.isCustomWindow) {
    return null;
  }

  document.documentElement.classList.add('is-ugram-electron-custom-shell');

  let container = document.getElementById('ugram-window-controls');
  if(container) {
    return container;
  }

  container = document.createElement('div');
  container.id = 'ugram-window-controls';
  container.className = 'ugram-window-controls';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Window controls');
  container.dataset.ugramWindowPlatform = controls.platform || '';
  container.dataset.ugramShellReady = 'true';

  const defs = [
    {
      action: 'minimize',
      title: 'Minimize',
      className: 'ugram-window-controls__control ugram-window-controls__control--minimize',
      pathD: 'M2 6h8',
      onClick: () => controls.minimize?.()
    },
    {
      action: 'maximize',
      title: 'Maximize',
      className: 'ugram-window-controls__control ugram-window-controls__control--maximize',
      pathD: 'M2.5 2.5h7v7h-7z',
      onClick: () => controls.toggleMaximize?.()
    },
    {
      action: 'close',
      title: 'Close',
      className: 'ugram-window-controls__control ugram-window-controls__control--close',
      pathD: 'M2.5 2.5l7 7M9.5 2.5l-7 7',
      onClick: () => controls.close?.()
    }
  ];

  for(const def of defs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = def.className;
    btn.title = def.title;
    btn.setAttribute('aria-label', def.title);
    btn.setAttribute('data-ugram-window-action', def.action);
    btn.appendChild(createControlSvg(def.pathD));
    btn.addEventListener('click', def.onClick);
    container.appendChild(btn);
  }

  document.body.appendChild(container);
  return container;
}

export function bootShellHost() {
  document.documentElement.classList.add('is-ugram-shell-host');
  applyThemeHint();
  mountShellWindowControls();
  const shell = initMultiModalShell({shellHost: true});

  window.addEventListener('storage', (event) => {
    if(event.key === THEME_HINT_KEY) {
      applyThemeHint();
    }
  });

  return shell;
}

if(typeof document !== 'undefined') {
  if(document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => bootShellHost(), {once: true});
  } else {
    bootShellHost();
  }
}
