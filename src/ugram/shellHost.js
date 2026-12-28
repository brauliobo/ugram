import '@/scss/components/_tokens.scss';
import '@/ugram/scss/multimodal.scss';
import {applyThemeHint, THEME_HINT_KEY} from '@helpers/themeHint';
import {getElectronWindowControls} from '@/ugram/multimodal/constants';
import {initMultiModalShell} from '@/ugram/multimodal/shellBar';

export function bootShellHost() {
  document.documentElement.classList.add('is-ugram-shell-host');
  if(getElectronWindowControls()?.isCustomWindow) {
    document.documentElement.classList.add('is-ugram-electron-custom-shell');
  }
  applyThemeHint({applyPalette: true});
  const shell = initMultiModalShell({shellHost: true});

  window.addEventListener('storage', (event) => {
    if(event.key === THEME_HINT_KEY) {
      applyThemeHint({applyPalette: true});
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
