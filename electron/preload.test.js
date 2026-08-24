import {readFileSync} from 'node:fs';
import path from 'node:path';
import {runInNewContext} from 'node:vm';
import {describe, expect, it} from 'vitest';

const preloadSource = readFileSync(path.join(process.cwd(), 'electron/preload.js'), 'utf8');

function loadPreload(platform) {
  let exposedHelpers;
  const sentMessages = [];

  runInNewContext(preloadSource, {
    process: {platform},
    require: (moduleName) => {
      expect(moduleName).toBe('electron');

      return {
        contextBridge: {
          exposeInMainWorld: (_name, helpers) => {
            exposedHelpers = helpers;
          }
        },
        ipcRenderer: {
          send: (...message) => sentMessages.push(message)
        }
      };
    }
  });

  return {helpers: exposedHelpers, sentMessages};
}

describe('Electron preload window shell bridge', () => {
  it('exposes only the shell actions and platform state required by the renderer', () => {
    const {helpers, sentMessages} = loadPreload('linux');

    expect(Object.keys(helpers)).toEqual(['openExternal', 'setContentProtection', 'windowControls']);
    expect(Object.keys(helpers.windowControls)).toEqual([
      'platform',
      'isCustomWindow',
      'close',
      'minimize',
      'toggleMaximize'
    ]);
    expect(helpers.windowControls).toMatchObject({
      platform:        'linux',
      isCustomWindow: true
    });

    helpers.openExternal('https://example.com');
    helpers.setContentProtection(1);
    helpers.windowControls.close();
    helpers.windowControls.minimize();
    helpers.windowControls.toggleMaximize();

    expect(sentMessages).toEqual([
      ['ugram-open-external', 'https://example.com'],
      ['ugram-content-protection', true],
      ['ugram-window-close'],
      ['ugram-window-minimize'],
      ['ugram-window-toggle-maximize']
    ]);
  });

  it('reports native macOS controls without enabling the custom shell', () => {
    const {helpers} = loadPreload('darwin');

    expect(helpers.windowControls).toMatchObject({
      platform:        'darwin',
      isCustomWindow: false
    });
  });
});
