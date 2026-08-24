import {describe, expect, it} from 'vitest';

const {getMacOSTitlebarDragRegionStyle, getMainWindowOptions, isMacOS} = require('./windowShell');

describe('Electron window shell', () => {
  it('recognizes only macOS as the native hidden titlebar platform', () => {
    expect(isMacOS('darwin')).toBe(true);
    expect(isMacOS('win32')).toBe(false);
    expect(isMacOS('linux')).toBe(false);
  });

  it('uses the native inset titlebar and traffic lights on macOS', () => {
    const options = getMainWindowOptions({
      platform:    'darwin',
      preloadPath: '/tmp/preload.js',
      devTools:    true
    });

    expect(options).toMatchObject({
      titleBarStyle:        'hiddenInset',
      trafficLightPosition: {x: 16, y: 16},
      webPreferences:       {
        preload:  '/tmp/preload.js',
        devTools: true,
        sandbox:  true
      }
    });
    expect(options.frame).toBeUndefined();
  });

  it('leaves non-macOS window decoration behavior unchanged', () => {
    const options = getMainWindowOptions({
      platform:    'linux',
      preloadPath: '/tmp/preload.js',
      devTools:    false
    });

    expect(options).toMatchObject({
      width:     1280,
      height:    860,
      minWidth:  900,
      minHeight: 640,
      show:      false,
      webPreferences: {
        preload:  '/tmp/preload.js',
        devTools: false,
        sandbox:  true
      }
    });
    expect(options.titleBarStyle).toBeUndefined();
    expect(options.trafficLightPosition).toBeUndefined();
  });

  it('reserves a small top inset for dragging without covering native controls', () => {
    const style = getMacOSTitlebarDragRegionStyle();

    expect(style).toContain('left: 84px');
    expect(style).toContain('height: 16px');
    expect(style).toContain('app-region: drag');
    expect(style).toContain('-webkit-app-region: drag');
  });
});
