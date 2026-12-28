import {describe, expect, it, vi} from 'vitest';

const {configureDisplayBackend, getDisplayBackend, getElectronLaunchArgs} = require('./displayBackend');

describe('Electron Linux display backend', () => {
  it('prefers native Wayland when both Wayland and XWayland DISPLAY are available', () => {
    expect(getDisplayBackend({
      platform: 'linux',
      env: {DISPLAY: ':99', WAYLAND_DISPLAY: 'wayland-0'}
    })).toBe('wayland');
  });

  it('selects X11 when only an X display is available', () => {
    expect(getDisplayBackend({
      platform: 'linux',
      env: {DISPLAY: ':99'}
    })).toBe('x11');
  });

  it('keeps native Wayland when no X display is available', () => {
    expect(getDisplayBackend({
      platform: 'linux',
      env: {WAYLAND_DISPLAY: 'wayland-0'}
    })).toBe('wayland');
  });

  it('allows an explicit Linux backend override', () => {
    expect(getDisplayBackend({
      platform: 'linux',
      env: {DISPLAY: ':99', ELECTRON_OZONE_PLATFORM: 'wayland'}
    })).toBe('wayland');
  });

  it('does not alter Darwin or other platform selection', () => {
    expect(getDisplayBackend({platform: 'darwin', env: {DISPLAY: ':99'}})).toBeUndefined();
    expect(getDisplayBackend({platform: 'win32', env: {DISPLAY: ':99'}})).toBeUndefined();
  });

  it('applies both Chromium ozone switches for Linux', () => {
    const commandLine = {appendSwitch: vi.fn(), getSwitchValue: vi.fn(() => '')};

    configureDisplayBackend(commandLine, {
      platform: 'linux',
      env:      {DISPLAY: ':99'}
    });

    expect(commandLine.appendSwitch).toHaveBeenCalledWith('ozone-platform', 'x11');
    expect(commandLine.appendSwitch).toHaveBeenCalledWith('ozone-platform-hint', 'x11');
    expect(commandLine.appendSwitch).not.toHaveBeenCalledWith('enable-features', expect.anything());
  });

  it('enables WebRTCPipeWireCapturer and disables Vulkan on Linux Wayland without duplicating features', () => {
    const commandLine = {
      appendSwitch:   vi.fn(),
      getSwitchValue: vi.fn((name) => name === 'enable-features' ? 'UseOzonePlatform' : '')
    };

    configureDisplayBackend(commandLine, {
      platform: 'linux',
      env:      {WAYLAND_DISPLAY: 'wayland-0'}
    });

    expect(commandLine.appendSwitch).toHaveBeenCalledWith('ozone-platform', 'wayland');
    expect(commandLine.appendSwitch).toHaveBeenCalledWith('ozone-platform-hint', 'wayland');
    expect(commandLine.appendSwitch).toHaveBeenCalledWith('enable-features', 'UseOzonePlatform,WebRTCPipeWireCapturer');
    expect(commandLine.appendSwitch).toHaveBeenCalledWith('disable-features', 'Vulkan');
  });

  it('prepends launch switches without changing Darwin arguments', () => {
    expect(getElectronLaunchArgs(['.'], {
      platform: 'linux',
      env:      {DISPLAY: ':99'}
    })).toEqual(['--ozone-platform=x11', '--ozone-platform-hint=x11', '.']);
    expect(getElectronLaunchArgs(['.'], {
      platform: 'linux',
      env:      {WAYLAND_DISPLAY: 'wayland-0'}
    })).toEqual([
      '--ozone-platform=wayland',
      '--ozone-platform-hint=wayland',
      '--enable-features=WebRTCPipeWireCapturer',
      '--disable-features=Vulkan',
      '.'
    ]);
    expect(getElectronLaunchArgs(['.'], {
      platform: 'darwin',
      env:      {DISPLAY: ':99'}
    })).toEqual(['.']);
  });
});
