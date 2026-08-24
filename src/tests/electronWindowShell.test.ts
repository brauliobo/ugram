import {beforeEach, describe, expect, it, vi} from 'vitest';
import installElectronWindowShell from '@helpers/electronWindowShell';

function createTitlebar() {
  document.body.innerHTML = `
    <div id="ugram-window-titlebar" hidden>
      <div data-ugram-window-drag-region>
        <button data-ugram-window-action="close"></button>
        <button data-ugram-window-action="minimize"></button>
        <button data-ugram-window-action="maximize"></button>
      </div>
    </div>
  `;
}

describe('Electron window shell', () => {
  beforeEach(() => {
    document.documentElement.className = '';
    vi.unstubAllGlobals();
    createTitlebar();
  });

  it('mounts custom controls and delegates window actions', () => {
    const close = vi.fn();
    const minimize = vi.fn();
    const toggleMaximize = vi.fn();
    vi.stubGlobal('electronHelpers', {
      openExternal: vi.fn(),
      windowControls: {
        platform: 'linux',
        isCustomWindow: true,
        close,
        minimize,
        toggleMaximize
      }
    });

    expect(installElectronWindowShell()).toBe(true);

    const titlebar = document.getElementById('ugram-window-titlebar') as HTMLElement;
    expect(titlebar.hidden).toBe(false);
    expect(document.documentElement.classList.contains('is-ugram-electron-custom-shell')).toBe(true);
    expect(titlebar.querySelector('[data-ugram-window-action="close"]')?.textContent).toBeTruthy();

    (titlebar.querySelector('[data-ugram-window-action="close"]') as HTMLButtonElement).click();
    (titlebar.querySelector('[data-ugram-window-action="minimize"]') as HTMLButtonElement).click();
    (titlebar.querySelector('[data-ugram-window-action="maximize"]') as HTMLButtonElement).click();
    (titlebar.querySelector('[data-ugram-window-drag-region]') as HTMLElement).dispatchEvent(new MouseEvent('dblclick'));

    expect(close).toHaveBeenCalledOnce();
    expect(minimize).toHaveBeenCalledOnce();
    expect(toggleMaximize).toHaveBeenCalledTimes(2);
  });

  it('does not mount in browser or macOS mode', () => {
    vi.stubGlobal('electronHelpers', {
      openExternal: vi.fn(),
      windowControls: {
        platform: 'darwin',
        isCustomWindow: false,
        close: vi.fn(),
        minimize: vi.fn(),
        toggleMaximize: vi.fn()
      }
    });

    expect(installElectronWindowShell()).toBe(false);
    expect((document.getElementById('ugram-window-titlebar') as HTMLElement).hidden).toBe(true);
    expect(document.documentElement.classList.contains('is-ugram-electron-custom-shell')).toBe(false);
  });
});
