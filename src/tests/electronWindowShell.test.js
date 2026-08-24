import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import installElectronWindowShell from '@helpers/electronWindowShell';
import {getShellCssVariables} from '@/ugram/ux/shellGeometry';
function createToolbar() {
    document.body.innerHTML = `
    <div class="main-search-sidebar-header">
      <div class="ugram-window-drag-spacer" data-ugram-window-drag-region></div>
      <div id="ugram-window-controls" class="ugram-window-controls" hidden>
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
        createToolbar();
    });
    it('mounts custom controls and delegates window actions', () => {
        var _a;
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
        const controlsElement = document.getElementById('ugram-window-controls');
        expect(controlsElement.hidden).toBe(false);
        expect(document.documentElement.classList.contains('is-ugram-electron-custom-shell')).toBe(true);
        expect(controlsElement.dataset.ugramWindowPlatform).toBe('linux');
        expect(Array.from(controlsElement.querySelectorAll('[data-ugram-window-action]')).map((button) => button.getAttribute('data-ugram-window-action'))).toEqual([
            'minimize',
            'maximize',
            'close'
        ]);
        expect((_a = controlsElement.querySelector('[data-ugram-window-action="close"]')) === null || _a === void 0 ? void 0 : _a.textContent).toBeTruthy();
        controlsElement.querySelector('[data-ugram-window-action="close"]').click();
        controlsElement.querySelector('[data-ugram-window-action="minimize"]').click();
        controlsElement.querySelector('[data-ugram-window-action="maximize"]').click();
        document.querySelector('[data-ugram-window-drag-region]').dispatchEvent(new MouseEvent('dblclick'));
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
        expect(document.getElementById('ugram-window-controls').hidden).toBe(true);
        expect(document.documentElement.classList.contains('is-ugram-electron-custom-shell')).toBe(false);
    });
    it('uses the conventional flat order on Windows', () => {
        vi.stubGlobal('electronHelpers', {
            openExternal: vi.fn(),
            windowControls: {
                platform: 'win32',
                isCustomWindow: true,
                close: vi.fn(),
                minimize: vi.fn(),
                toggleMaximize: vi.fn()
            }
        });
        expect(installElectronWindowShell()).toBe(true);
        expect(Array.from(document.querySelectorAll('[data-ugram-window-action]')).map((button) => button.getAttribute('data-ugram-window-action'))).toEqual([
            'minimize',
            'maximize',
            'close'
        ]);
    });
    it('mounts controls in the existing sidebar toolbar instead of a standalone window bar', () => {
        const index = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
        const styles = readFileSync(resolve(process.cwd(), 'src/ugram/scss/ugram.scss'), 'utf8');
        const shellVariables = getShellCssVariables();
        expect(index).not.toContain('ugram-window-titlebar');
        expect(index.indexOf('main-search-sidebar-header')).toBeLessThan(index.indexOf('ugram-window-controls'));
        expect(styles).toContain('height: var(--ugram-shell-toolbar-height');
        expect(styles).toContain('min-height: var(--ugram-shell-toolbar-height');
        expect(shellVariables['--ugram-ux-shell-titlebar-height']).toBe(shellVariables['--ugram-ux-shell-toolbar-height']);
    });
});
