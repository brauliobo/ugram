import {readFileSync} from 'node:fs';
import path from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import {APP_TITLE} from '@config/app';
import {positionFloatingMenu} from '@helpers/positionMenu';
import VideoPlayer, {resolveVideoPipTitle} from '@lib/mediaPlayer';

const rootDir = process.cwd();

function createMockPipWindow({width = 480, height = 270} = {}) {
  const pipDoc = document.implementation.createHTMLDocument('about:blank');
  const listeners = new Map();
  let closed = false;
  const pipWin = {
    document: pipDoc,
    innerWidth: width,
    innerHeight: height,
    get closed() {
      return closed;
    },
    focus: vi.fn(),
    close: vi.fn(() => {
      closed = true;
    }),
    requestAnimationFrame: vi.fn(() => 1),
    cancelAnimationFrame: vi.fn(),
    addEventListener: vi.fn((type, fn) => {
      if(!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type).add(fn);
    }),
    removeEventListener: vi.fn((type, fn) => {
      listeners.get(type)?.delete(fn);
    }),
    dispatchEvent(event) {
      listeners.get(event.type)?.forEach((fn) => fn(event));
      return true;
    }
  };
  Object.defineProperty(pipDoc, 'defaultView', {
    configurable: true,
    value: pipWin
  });
  return pipWin;
}

describe('Video PiP title resolution, live mirror controls, and speed menu', () => {
  let prevElectronHelpers;
  let openSpy;

  beforeEach(() => {
    prevElectronHelpers = window.electronHelpers;
    appMediaPlaybackController.playbackRate = 1;
    appMediaPlaybackController.volume = 1;
    appMediaPlaybackController.muted = false;
  });

  afterEach(() => {
    openSpy?.mockRestore();
    openSpy = undefined;
    window.electronHelpers = prevElectronHelpers;
    document.body.innerHTML = '';
  });

  it('resolves PiP title from first non-empty caption line, then filename, then Ugram fallback', () => {
    expect(resolveVideoPipTitle({
      message: {message: '\n   \nFirst   caption   line\nSecond line'},
      media: {file_name: 'ignored.mp4'}
    })).toBe('First caption line');

    expect(resolveVideoPipTitle({
      message: {message: '   \n\t  '},
      media: {file_name: 'vacation_clip.mp4'}
    })).toBe('vacation_clip.mp4');

    expect(resolveVideoPipTitle({
      message: {},
      media: {
        attributes: [
          {_: 'documentAttributeVideo', duration: 12},
          {_: 'documentAttributeFilename', file_name: 'attr_video.webm'}
        ]
      }
    })).toBe('attr_video.webm');

    expect(resolveVideoPipTitle({
      message: {message: 'localhost:18181'},
      media: {}
    })).toBe(APP_TITLE);

    expect(resolveVideoPipTitle({
      message: {message: 'Telegram Web'},
      media: {}
    })).toBe(APP_TITLE);

    const longCaption = 'A'.repeat(160);
    const clamped = resolveVideoPipTitle({message: {message: longCaption}});
    expect(clamped.length).toBe(120);
    expect(clamped.endsWith('…')).toBe(true);
  });

  it('positions floating menus within their ownerDocument viewport without top/bottom collisions', () => {
    const pipWin = createMockPipWindow({width: 320, height: 220});
    const menu = pipWin.document.createElement('div');
    Object.defineProperty(menu, 'clientWidth', {configurable: true, value: 224});
    Object.defineProperty(menu, 'clientHeight', {configurable: true, value: 240});
    menu.style.bottom = '48px';
    menu.style.right = '12px';

    positionFloatingMenu(
      {left: 260, top: 185, right: 296, bottom: 215, width: 36, height: 30},
      menu,
      'top-end',
      [0, 8]
    );

    expect(menu.style.right).toBe('auto');
    expect(menu.style.bottom).toBe('auto');
    expect(Number.parseFloat(menu.style.left)).toBeGreaterThanOrEqual(16);
    expect(Number.parseFloat(menu.style.left) + 224).toBeLessThanOrEqual(320 - 16);
    expect(Number.parseFloat(menu.style.top)).toBeGreaterThanOrEqual(16);
  });

  it('keeps the source video in opener document, mirrors via captureStream, reuses full VideoPlayer controls, and restores cleanly', async() => {
    const focusMainWindow = vi.fn();
    window.electronHelpers = {
      pip: {
        supported: true,
        focusMainWindow
      }
    };
    const pipWin = createMockPipWindow({width: 480, height: 270});
    openSpy = vi.spyOn(window, 'open').mockReturnValue(pipWin);

    const host = document.createElement('div');
    const video = document.createElement('video');
    Object.defineProperty(video, 'duration', {configurable: true, value: 42});
    Object.defineProperty(video, 'currentTime', {configurable: true, writable: true, value: 10});
    Object.defineProperty(video, 'paused', {configurable: true, writable: true, value: false});
    Object.defineProperty(video, 'readyState', {configurable: true, value: 4});
    video.play = vi.fn(() => Promise.resolve());
    video.pause = vi.fn(() => {
      video.paused = true;
    });

    const stopTrack = vi.fn();
    const fakeTrack = {kind: 'video', readyState: 'live', stop: stopTrack};
    const fakeStream = {
      getVideoTracks: () => [fakeTrack],
      getTracks: () => [fakeTrack],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    };
    video.captureStream = vi.fn(() => fakeStream);

    host.append(video);
    document.body.append(host);

    const onPip = vi.fn();
    const onPipClose = vi.fn();
    const player = new VideoPlayer({
      video,
      play: false,
      width: 640,
      height: 360,
      title: 'Rocket Launch\nMore details',
      onPip,
      onPipClose
    });

    expect(player.openElectronVideoPip()).toBe(true);
    expect(openSpy).toHaveBeenCalledWith('about:blank', 'ugram-video-pip', 'width=480,height=270');

    // 1. Source video stays in opener document inside the keeper (never triggers DidMoveToNewDocument)
    expect(video.ownerDocument).toBe(document);
    const keeper = document.body.querySelector('.ugram-pip-video-keeper');
    expect(keeper).toBeTruthy();
    expect(keeper.contains(video)).toBe(true);

    // 2. PiP window receives the real VideoPlayer wrapper & controls + live mirror video + video title
    expect(pipWin.document.title).toBe('Rocket Launch');
    expect(pipWin.document.body.contains(player.wrapper)).toBe(true);
    expect(player.wrapper.classList.contains('ckin__pip')).toBe(true);
    expect(player.wrapper.style.visibility).toBe('');
    expect(player.wrapper.querySelector('[data-testid="pip-title"]')?.textContent).toBe('Rocket Launch');
    const brandIcon = player.wrapper.querySelector('.ugram-pip__brand-icon');
    expect(brandIcon?.tagName).toBe('IMG');
    expect(brandIcon?.getAttribute('src')).toBe('assets/img/ugram-logo.svg');
    expect(player.wrapper.querySelector('.default__controls')).toBeTruthy();
    expect(player.wrapper.querySelector('.progress-line')).toBeTruthy();
    expect(player.wrapper.querySelector('.player-volume')).toBeTruthy();
    expect(player.wrapper.querySelector('[data-testid="video-playback-rate"]')).toBeTruthy();

    const mirrorVideo = player.wrapper.querySelector('[data-testid="pip-mirror-video"]');
    expect(mirrorVideo).toBeTruthy();
    expect(mirrorVideo.ownerDocument).toBe(pipWin.document);
    expect(mirrorVideo.muted).toBe(true);
    expect(video.captureStream).toHaveBeenCalledOnce();
    expect(mirrorVideo.srcObject).toBeTruthy();
    expect(onPip).toHaveBeenLastCalledWith(true);

    // 3. Speed menu opens inside PiP window's document (not opener document) and closes cleanly
    const rateBtn = player.wrapper.querySelector('[data-testid="video-playback-rate"]');
    expect(rateBtn).toBeTruthy();
    rateBtn.click();
    await Promise.resolve();
    await Promise.resolve();
    const speedMenuInPip = pipWin.document.body.querySelector('[data-testid="playback-speed-menu"]');
    expect(speedMenuInPip).toBeTruthy();
    expect(speedMenuInPip.ownerDocument).toBe(pipWin.document);
    expect(player.playbackRateButton.controls.isMenuOpen()).toBe(true);

    // 4. Toggling PiP button again returns cleanly to the opener window and closes any open PiP speed menu
    player.requestPictureInPicture();
    expect(pipWin.close).toHaveBeenCalledOnce();
    expect(stopTrack).toHaveBeenCalledOnce();
    expect(focusMainWindow).toHaveBeenCalledOnce();
    expect(onPip).toHaveBeenLastCalledWith(false);
    expect(onPipClose).not.toHaveBeenCalled();
    expect(player.playbackRateButton.controls.isMenuOpen()).toBe(false);
    expect(document.body.querySelector('.ugram-pip-video-keeper')).toBeNull();
    expect(player.wrapper.ownerDocument).toBe(document);
    expect(player.wrapper.classList.contains('ckin__pip')).toBe(false);
    expect(player.wrapper.contains(video)).toBe(true);
    expect(player.wrapper.querySelector('[data-testid="pip-mirror-video"]')).toBeNull();

    player.cleanup();
  });

  it('uses canonical design tokens with zero raw px/rem/em/ms/s literals in speed menu and player styles', () => {
    const rawUnitRe = /(?<![a-zA-Z0-9_-])(?:\d+\.?\d*|\.\d+)(?:px|rem|em|ms|s)\b/g;
    for(const relPath of ['src/scss/partials/_playbackSpeed.scss', 'src/scss/partials/_ckin.scss']) {
      const content = readFileSync(path.join(rootDir, relPath), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
      expect(content.match(rawUnitRe), relPath).toBeNull();
    }

    const speedScss = readFileSync(path.join(rootDir, 'src/scss/partials/_playbackSpeed.scss'), 'utf8');
    expect(speedScss).toContain('position: fixed;');
    expect(speedScss).toContain('top: auto;');
    expect(speedScss).toContain('bottom: auto;');
    expect(speedScss).toContain('var(--menu-background-color)');
    expect(speedScss).toContain('::-webkit-slider-thumb');

    const rateBtnVue = readFileSync(path.join(rootDir, 'src/vue/media/PlaybackRateButton.vue'), 'utf8');
    expect(rateBtnVue).toContain('positionFloatingMenu');
    expect(rateBtnVue).not.toContain('positionMenuTrigger');
    expect(rateBtnVue).toContain('ownerDocument');
  });
});
