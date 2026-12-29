import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@components/mediaViewer/base/openMedia', () => ({
  loadQualityLevelsDownloadOptions: vi.fn(() => Promise.resolve()),
  openMediaBase: vi.fn(() => Promise.resolve())
}));
vi.mock('@components/avatarNew', () => ({
  avatarNew: vi.fn(() => ({node: document.createElement('div'), readyThumbPromise: Promise.resolve()})),
  findUpAvatar: vi.fn(() => null)
}));
vi.mock('@components/wrappers/peerTitle', () => ({
  default: vi.fn(() => document.createElement('span'))
}));

import EmptyListLoader from '@helpers/emptyListLoader';
import contextMenuController from '@helpers/contextMenuController';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import AppMediaViewerBase from '@components/mediaViewer/base';
import {
  saveCurrentMediaAs,
  showCurrentMediaInFolder
} from '@components/mediaViewer/base/zoomAndRotate';
import appDownloadManager from '@lib/appDownloadManager';
import downloadsRegistry from '@lib/downloadsRegistry';
import VideoPlayer from '@lib/mediaPlayer';
import {VIDEO_FRAME_STEP_SECONDS} from '@lib/mediaPlayer/parts/playerControls';
import {
  convertSrtToVtt,
  createSubtitlesController,
  isWebVtt
} from '@lib/mediaPlayer/parts/subtitles';

function createMockViewer({withCopyButton = true, onDownloadClick = vi.fn(), onCopyMediaClick = vi.fn()} = {}) {
  const viewer = new AppMediaViewerBase(new EmptyListLoader(), withCopyButton ? ['copy'] : []);
  viewer.onDownloadClick = onDownloadClick;
  if(withCopyButton) {
    viewer.onCopyMediaClick = onCopyMediaClick;
  }
  viewer.initialContentRect = {
    left: 100,
    top: 50,
    right: 500,
    bottom: 350,
    width: 400,
    height: 300
  };
  viewer.target = {
    element: viewer.content.media,
    media: {
      _: 'document',
      id: '123',
      mime_type: 'image/jpeg',
      file_name: 'photo_01.jpg'
    }
  };
  const img = document.createElement('img');
  viewer.content.mover.append(img);
  document.body.append(viewer.wholeDiv);
  viewer.setListeners();
  return {viewer, img, onDownloadClick, onCopyMediaClick};
}

function createMockVideo({duration = 120, currentTime = 10, paused = true, textTracks} = {}) {
  const host = document.createElement('div');
  const video = document.createElement('video');
  Object.defineProperty(video, 'duration', {configurable: true, value: duration});
  Object.defineProperty(video, 'currentTime', {configurable: true, writable: true, value: currentTime});
  Object.defineProperty(video, 'paused', {configurable: true, writable: true, value: paused});
  Object.defineProperty(video, 'readyState', {configurable: true, value: 4});
  video.play = vi.fn(() => {
    video.paused = false;
    return Promise.resolve();
  });
  video.pause = vi.fn(() => {
    video.paused = true;
  });
  if(textTracks !== undefined) {
    Object.defineProperty(video, 'textTracks', {configurable: true, value: textTracks});
  }
  host.append(video);
  document.body.append(host);
  return {host, video};
}

async function flushUi() {
  for(let i = 0; i < 12; ++i) {
    await Promise.resolve();
  }
}

describe('Media Viewer flip transforms & right-click context menu', () => {
  let prevElectronHelpers;

  beforeEach(() => {
    prevElectronHelpers = window.electronHelpers;
    delete window.electronHelpers;
    downloadsRegistry.clear();
  });

  afterEach(() => {
    contextMenuController.close();
    window.electronHelpers = prevElectronHelpers;
    downloadsRegistry.clear();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('tracks flipX / flipY in CSS transform matrix alongside rotation and resets on slide change and close', () => {
    const {viewer} = createMockViewer();
    const lockControls = vi.fn();
    viewer.videoPlayer = {lockControls};

    expect(viewer.flipX).toBe(false);
    expect(viewer.flipY).toBe(false);
    expect(viewer.isFlipped()).toBe(false);
    expect(viewer.buildMoversTransform()).not.toContain('scale(-1');

    viewer.flipMediaHorizontal();
    expect(viewer.flipX).toBe(true);
    expect(viewer.flipY).toBe(false);
    expect(viewer.isFlipped()).toBe(true);
    expect(viewer.moversContainer.style.transform).toContain('scale(-1, 1)');
    expect(lockControls).toHaveBeenLastCalledWith(false);

    viewer.flipMediaVertical();
    expect(viewer.flipX).toBe(true);
    expect(viewer.flipY).toBe(true);
    expect(viewer.moversContainer.style.transform).toContain('scale(-1, -1)');

    viewer.rotateMedia();
    expect(viewer.rotation).toBe(-90);
    expect(viewer.moversContainer.style.transform).toContain('scale(-1, -1) rotate(-90deg)');

    // Resetting flip keeps rotation intact when still rotated
    viewer.resetFlip(true);
    expect(viewer.flipX).toBe(false);
    expect(viewer.flipY).toBe(false);
    expect(viewer.moversContainer.style.transform).toContain('rotate(-90deg)');
    expect(viewer.moversContainer.style.transform).not.toContain('scale(-1');

    // Resetting flip when unrotated and unzoomed clears transform cleanly
    viewer.rotation = 0;
    viewer.flipMediaVertical();
    expect(viewer.moversContainer.style.transform).toContain('scale(1, -1)');
    viewer.resetFlip(true);
    expect(viewer.flipY).toBe(false);
    expect(viewer.moversContainer.style.transform).toBe('');
    expect(lockControls).toHaveBeenLastCalledWith(undefined);

    // Slide change via _openMedia resets flip state before delegating
    viewer.flipMediaHorizontal();
    expect(viewer.flipX).toBe(true);
    viewer.setMoverPromise = null;
    const resetSpy = vi.spyOn(viewer, 'resetFlip');
    void viewer._openMedia({
      media: {_: 'photo', sizes: []},
      fromId: 0,
      timestamp: 0,
      fromRight: 1,
      noAuthor: true
    }).catch(() => {});
    expect(resetSpy).toHaveBeenCalledWith(true);
    expect(viewer.flipX).toBe(false);
    expect(viewer.flipY).toBe(false);

    // Closing resets flip state too
    viewer.setMoverPromise = null;
    viewer.setMoverAnimationPromise = null;
    viewer.flipMediaVertical();
    expect(viewer.flipY).toBe(true);
    viewer.setMoverToTarget = vi.fn(() => Promise.resolve({onAnimationEnd: Promise.resolve()}));
    void viewer.close();
    expect(viewer.flipX).toBe(false);
    expect(viewer.flipY).toBe(false);
  });

  it('opens a right-click context menu with flip, rotate, copy, save as, and conditional Electron Show in Folder', async() => {
    const {viewer, img, onDownloadClick, onCopyMediaClick} = createMockViewer();

    // Without electronHelpers.downloads, Show in Folder is omitted
    img.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 120, clientY: 140}));
    await flushUi();

    let menu = document.body.querySelector('.btn-menu.contextmenu');
    expect(menu).toBeTruthy();
    expect(menu.querySelector('.media-viewer-context-copy')?.textContent).toContain('Copy Image');
    expect(menu.querySelector('.media-viewer-context-flip-x')?.textContent).toContain('Flip Horizontal');
    expect(menu.querySelector('.media-viewer-context-flip-y')?.textContent).toContain('Flip Vertical');
    expect(menu.querySelector('.media-viewer-context-rotate')?.textContent).toContain('Rotate Left');
    expect(menu.querySelector('.media-viewer-context-download')?.textContent).toContain('Save As');
    expect(menu.querySelector('.media-viewer-context-show-in-folder')).toBeNull();

    // Trigger Flip Horizontal from context menu
    simulateClickEvent(menu.querySelector('.media-viewer-context-flip-x'));
    expect(viewer.flipX).toBe(true);
    menu.remove();

    // Re-open with Electron downloads helper present
    const showInFolder = vi.fn();
    window.electronHelpers = {downloads: {showInFolder}};
    viewer.target.filePath = '/home/user/Downloads/photo_01.jpg';

    img.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 120, clientY: 140}));
    await flushUi();

    menu = document.body.querySelector('.btn-menu.contextmenu');
    expect(menu).toBeTruthy();
    const showBtn = menu.querySelector('.media-viewer-context-show-in-folder');
    expect(showBtn?.textContent).toContain('Show in Folder');
    simulateClickEvent(showBtn);
    expect(showInFolder).toHaveBeenCalledWith('/home/user/Downloads/photo_01.jpg');
    menu.remove();

    // Verify Copy Image, Rotate Left, Save As callbacks
    img.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 120, clientY: 140}));
    await flushUi();
    menu = document.body.querySelector('.btn-menu.contextmenu');
    simulateClickEvent(menu.querySelector('.media-viewer-context-rotate'));
    expect(viewer.rotation).toBe(-90);
    menu.remove();

    img.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 120, clientY: 140}));
    await flushUi();
    menu = document.body.querySelector('.btn-menu.contextmenu');
    simulateClickEvent(menu.querySelector('.media-viewer-context-copy'));
    expect(onCopyMediaClick).toHaveBeenCalledOnce();
    menu.remove();

    img.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 120, clientY: 140}));
    await flushUi();
    menu = document.body.querySelector('.btn-menu.contextmenu');
    simulateClickEvent(menu.querySelector('.media-viewer-context-download'));
    expect(onDownloadClick).toHaveBeenCalledOnce();
    menu.remove();

    // Protected (no-forwards) media hides Copy, Save As, and Show in Folder
    viewer.wholeDiv.classList.add('no-forwards');
    img.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 120, clientY: 140}));
    await flushUi();
    menu = document.body.querySelector('.btn-menu.contextmenu');
    expect(menu.querySelector('.media-viewer-context-copy')).toBeNull();
    expect(menu.querySelector('.media-viewer-context-download')).toBeNull();
    expect(menu.querySelector('.media-viewer-context-show-in-folder')).toBeNull();
    expect(menu.querySelector('.media-viewer-context-flip-x')).toBeTruthy();

    // Right-clicking topbar does not open viewer context menu
    contextMenuController.close();
    menu.remove();
    viewer.topbar.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 10, clientY: 10}));
    await flushUi();
    expect(document.body.querySelector('.btn-menu.contextmenu.active')).toBeNull();
  });

  it('invokes native downloads.saveFileAs for Save As with photo/document bytes, caches target.filePath, and falls back when unavailable', async() => {
    const {viewer, onDownloadClick} = createMockViewer();
    const photoMedia = {
      _: 'photo',
      id: '98765',
      sizes: [
        {_: 'photoSize', type: 'm', w: 320, h: 240, size: 5000},
        {_: 'photoSize', type: 'y', w: 1280, h: 960, size: 42000}
      ]
    };
    viewer.target = {
      element: viewer.content.media,
      peerId: 1001,
      mid: 42,
      media: photoMedia
    };

    const photoBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x01, 0x02]);
    const downloadSpy = vi.spyOn(appDownloadManager, 'downloadMedia').mockResolvedValue(
      new Blob([photoBytes], {type: 'image/jpeg'})
    );
    const saveFileAs = vi.fn(async() => ({
      ok: true,
      canceled: false,
      filePath: '/home/user/Pictures/saved_photo.jpg',
      fileName: 'saved_photo.jpg',
      size: photoBytes.length
    }));
    window.electronHelpers = {downloads: {saveFileAs}};

    await saveCurrentMediaAs(viewer);

    expect(downloadSpy).toHaveBeenCalledWith({
      media: photoMedia,
      thumb: photoMedia.sizes[1]
    });
    expect(saveFileAs).toHaveBeenCalledOnce();
    const saveArg = saveFileAs.mock.calls[0][0];
    expect(saveArg.fileName).toBe('photo_98765.jpg');
    expect(saveArg.displayName).toBe('photo_98765.jpg');
    expect(saveArg.mimeType).toBe('image/jpeg');
    expect(Array.from(saveArg.data)).toEqual(Array.from(photoBytes));
    expect(viewer.target.filePath).toBe('/home/user/Pictures/saved_photo.jpg');
    expect(onDownloadClick).not.toHaveBeenCalled();

    // Document media preserves explicit file_name and canceled Save As does not trigger fallback
    const docBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    downloadSpy.mockResolvedValueOnce(new Blob([docBytes], {type: 'application/pdf'}));
    saveFileAs.mockResolvedValueOnce({ok: false, canceled: true, filePath: null});
    viewer.target = {
      element: viewer.content.media,
      media: {
        _: 'document',
        id: '333',
        mime_type: 'application/pdf',
        file_name: 'quarterly_report.pdf'
      }
    };

    await saveCurrentMediaAs(viewer);
    expect(saveFileAs).toHaveBeenCalledTimes(2);
    expect(saveFileAs.mock.calls[1][0].fileName).toBe('quarterly_report.pdf');
    expect(Array.from(saveFileAs.mock.calls[1][0].data)).toEqual(Array.from(docBytes));
    expect(onDownloadClick).not.toHaveBeenCalled();

    // Error response falls back to viewer.onDownloadClick
    downloadSpy.mockResolvedValueOnce(new Blob([docBytes], {type: 'application/pdf'}));
    saveFileAs.mockResolvedValueOnce({ok: false, canceled: false, error: 'Dialog failed'});
    await saveCurrentMediaAs(viewer);
    expect(onDownloadClick).toHaveBeenCalledOnce();

    // Without saveFileAs helper (web mode), immediately delegates to viewer.onDownloadClick
    delete window.electronHelpers;
    await saveCurrentMediaAs(viewer);
    expect(onDownloadClick).toHaveBeenCalledTimes(2);
  });

  it('reveals existing filePath or history match in Show in Folder, and downloads via saveToDownloads when a Telegram photo is not yet on disk', async() => {
    const {viewer} = createMockViewer();
    const photoMedia = {
      _: 'photo',
      id: '7777',
      sizes: [
        {_: 'photoSize', type: 'x', w: 800, h: 600, size: 24000}
      ]
    };
    const photoBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xdb]);
    const downloadSpy = vi.spyOn(appDownloadManager, 'downloadMedia').mockResolvedValue(
      new Blob([photoBytes], {type: 'image/jpeg'})
    );

    const showInFolder = vi.fn(async(filePath) => ({ok: true, filePath}));
    const saveToDownloads = vi.fn(async({fileName}) => ({
      ok: true,
      filePath: `/home/user/Downloads/${fileName}`,
      fileName,
      size: photoBytes.length
    }));
    const getHistory = vi.fn(async() => []);
    window.electronHelpers = {
      downloads: {showInFolder, saveToDownloads, getHistory}
    };

    // Case 1: Telegram photo not yet on disk -> downloads, saves via saveToDownloads, reveals saved path
    viewer.target = {
      element: viewer.content.media,
      peerId: 2002,
      mid: 88,
      media: photoMedia
    };

    const revealed = await showCurrentMediaInFolder(viewer);
    expect(revealed).toBe(true);
    expect(downloadSpy).toHaveBeenCalledWith({
      media: photoMedia,
      thumb: photoMedia.sizes[0]
    });
    expect(saveToDownloads).toHaveBeenCalledOnce();
    expect(saveToDownloads.mock.calls[0][0]).toMatchObject({
      fileName: 'photo_7777.jpg',
      displayName: 'photo_7777.jpg',
      mimeType: 'image/jpeg',
      peerId: 2002,
      mid: 88
    });
    expect(Array.from(saveToDownloads.mock.calls[0][0].data)).toEqual(Array.from(photoBytes));
    expect(showInFolder).toHaveBeenCalledWith('/home/user/Downloads/photo_7777.jpg');
    expect(viewer.target.filePath).toBe('/home/user/Downloads/photo_7777.jpg');

    // Case 2: Subsequent call uses cached viewer.target.filePath directly without re-saving
    showInFolder.mockClear();
    saveToDownloads.mockClear();
    await showCurrentMediaInFolder(viewer);
    expect(saveToDownloads).not.toHaveBeenCalled();
    expect(showInFolder).toHaveBeenCalledWith('/home/user/Downloads/photo_7777.jpg');

    // Case 3: Fresh viewer target without filePath resolves existing file from native history match
    delete viewer.target.filePath;
    showInFolder.mockClear();
    getHistory.mockResolvedValueOnce([{
      id: 'hist-1',
      fileName: 'photo_7777.jpg',
      displayName: 'photo_7777.jpg',
      filePath: '/home/user/Downloads/photo_7777.jpg',
      peerId: 2002,
      mid: 88,
      status: 'completed'
    }]);
    await showCurrentMediaInFolder(viewer);
    expect(saveToDownloads).not.toHaveBeenCalled();
    expect(showInFolder).toHaveBeenCalledWith('/home/user/Downloads/photo_7777.jpg');
    expect(viewer.target.filePath).toBe('/home/user/Downloads/photo_7777.jpg');

    // Case 4: If cached filePath was deleted from disk (showInFolder returns ok:false), re-saves via saveToDownloads and reveals
    showInFolder.mockReset();
    showInFolder
      .mockResolvedValueOnce({ok: false, filePath: '/home/user/Downloads/photo_7777.jpg', error: 'File not found'})
      .mockResolvedValueOnce({ok: true, filePath: '/home/user/Downloads/photo_7777.jpg'});
    saveToDownloads.mockClear();

    const recovered = await showCurrentMediaInFolder(viewer);
    expect(recovered).toBe(true);
    expect(saveToDownloads).toHaveBeenCalledOnce();
    expect(showInFolder).toHaveBeenCalledTimes(2);
    expect(showInFolder).toHaveBeenLastCalledWith('/home/user/Downloads/photo_7777.jpg');
  });
});

describe('Video player frame-stepping (. / ,) and subtitles', () => {
  beforeEach(() => {
    appMediaPlaybackController.playbackRate = 1;
    appMediaPlaybackController.volume = 1;
    appMediaPlaybackController.muted = false;
  });

  afterEach(() => {
    vi.useRealTimers();
    contextMenuController.close();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('steps +1/30s on "." and -1/30s on "," when paused, shows compact OSD, and ignores while playing or editing', () => {
    vi.useFakeTimers();
    const {video} = createMockVideo({duration: 10, currentTime: 5, paused: true});
    const player = new VideoPlayer({
      video,
      play: false,
      listenKeyboardEvents: 'always'
    });

    // Forward 1 frame on "."
    document.dispatchEvent(new KeyboardEvent('keydown', {key: '.', code: 'Period', bubbles: true, cancelable: true}));
    expect(video.currentTime).toBeCloseTo(5 + VIDEO_FRAME_STEP_SECONDS, 6);
    const osd = player.wrapper.querySelector('[data-testid="frame-step-osd"]');
    expect(osd).toBeTruthy();
    expect(osd.textContent).toBe('+1 frame');
    expect(osd.dataset.visible).toBe('true');

    // Backward 1 frame on ","
    document.dispatchEvent(new KeyboardEvent('keydown', {key: ',', code: 'Comma', bubbles: true, cancelable: true}));
    expect(video.currentTime).toBeCloseTo(5, 6);
    expect(osd.textContent).toBe('-1 frame');
    expect(osd.dataset.visible).toBe('true');

    // Clamps at 0 and duration
    video.currentTime = 0.01;
    document.dispatchEvent(new KeyboardEvent('keydown', {key: ',', code: 'Comma', bubbles: true, cancelable: true}));
    expect(video.currentTime).toBe(0);

    video.currentTime = 9.99;
    document.dispatchEvent(new KeyboardEvent('keydown', {key: '.', code: 'Period', bubbles: true, cancelable: true}));
    expect(video.currentTime).toBe(10);

    // Auto-hides OSD after timeout
    vi.advanceTimersByTime(1000);
    expect(osd.dataset.visible).toBe('false');

    // Ignored when video is playing
    video.paused = false;
    video.currentTime = 4;
    document.dispatchEvent(new KeyboardEvent('keydown', {key: '.', code: 'Period', bubbles: true, cancelable: true}));
    expect(video.currentTime).toBe(4);
    expect(osd.dataset.visible).toBe('false');

    // Ignored inside editable input
    video.paused = true;
    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', {key: '.', code: 'Period', bubbles: true, cancelable: true}));
    expect(video.currentTime).toBe(4);

    // Cleanup removes OSD element cleanly
    player.cleanup();
    expect(player.wrapper.querySelector('[data-testid="frame-step-osd"]')).toBeNull();
  });

  it('converts SRT to spec-compliant WebVTT and preserves existing WebVTT', () => {
    const srt = [
      '\uFEFF1',
      '00:00:01,500 --> 00:00:04,250',
      '{\\an8}Hello, world!',
      'Line two',
      '',
      '2',
      '0:01:02,000 --> 0:01:05,125',
      '<i>Italic cue</i>'
    ].join('\r\n');

    const vtt = convertSrtToVtt(srt);
    expect(isWebVtt(vtt)).toBe(true);
    expect(vtt).toBe(
      'WEBVTT\n\n' +
      '00:00:01.500 --> 00:00:04.250\n' +
      'Hello, world!\n' +
      'Line two\n\n' +
      '00:01:02.000 --> 00:01:05.125\n' +
      '<i>Italic cue</i>\n'
    );

    const existingVtt = 'WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nAlready VTT';
    expect(isWebVtt(existingVtt)).toBe(true);
    expect(convertSrtToVtt(existingVtt)).toBe('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nAlready VTT\n');
  });

  it('attaches <track> elements, supports native textTracks + external .srt/.vtt loading, and disposes blob URLs via ObjectURLScope', async() => {
    const createdUrls = [];
    const revokedUrls = [];
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      const url = `blob:https://ugram.test/sub-${createdUrls.length + 1}`;
      createdUrls.push(url);
      return url;
    });
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => {
      revokedUrls.push(url);
    });

    const nativeTrack = {
      kind: 'subtitles',
      label: 'English (Embedded)',
      language: 'en',
      mode: 'disabled'
    };
    const {video} = createMockVideo({
      textTracks: [nativeTrack]
    });

    const onChange = vi.fn();
    const controller = createSubtitlesController({video, onChange});

    expect(controller.getTracks()).toHaveLength(1);
    expect(controller.getTracks()[0]).toMatchObject({
      id: 'native-0',
      label: 'English (Embedded)',
      external: false,
      active: false
    });

    // Enable native track
    controller.selectTrack('native-0');
    expect(nativeTrack.mode).toBe('showing');
    expect(controller.getActiveTrackId()).toBe('native-0');

    // Load external .srt file
    const srtFile = new File(
      ['1\n00:00:01,000 --> 00:00:03,000\nHola mundo\n'],
      'spanish_subs.srt',
      {type: 'application/x-subrip'}
    );
    const added = await controller.loadFromFile(srtFile);
    expect(added).toBeTruthy();
    expect(added.label).toBe('spanish_subs');
    expect(added.url).toBe('blob:https://ugram.test/sub-1');
    expect(createSpy).toHaveBeenCalledOnce();
    expect(nativeTrack.mode).toBe('disabled');
    expect(controller.getActiveTrackId()).toBe(added.id);

    const trackEl = video.querySelector('track[kind="subtitles"]');
    expect(trackEl).toBeTruthy();
    expect(trackEl.src).toBe('blob:https://ugram.test/sub-1');
    expect(trackEl.label).toBe('spanish_subs');
    expect(trackEl.default).toBe(true);

    // Disable subtitles
    controller.selectTrack(null);
    expect(controller.getActiveTrackId()).toBeNull();
    expect(trackEl.default).toBe(false);

    // Dispose revokes all blob URLs and removes attached <track> elements
    controller.dispose();
    expect(revokeSpy).toHaveBeenCalledWith('blob:https://ugram.test/sub-1');
    expect(revokedUrls).toEqual(['blob:https://ugram.test/sub-1']);
    expect(video.querySelectorAll('track')).toHaveLength(0);
  });

  it('wires subtitle picker toggle in VideoPlayer controls and cleans up on player.cleanup()', async() => {
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:https://ugram.test/player-sub-1');

    const {video} = createMockVideo({duration: 60, currentTime: 0, paused: true});
    const player = new VideoPlayer({
      video,
      play: false
    });

    const subToggle = player.wrapper.querySelector('[data-testid="video-subtitles-toggle"]');
    expect(subToggle).toBeTruthy();
    expect(subToggle.dataset.active).toBe('false');

    const track = player.subtitlesController.addExternalTrack({
      label: 'French',
      srclang: 'fr',
      content: '1\n00:00:00,500 --> 00:00:02,000\nBonjour\n'
    });
    expect(subToggle.dataset.active).toBe('true');
    expect(subToggle.getAttribute('aria-pressed')).toBe('true');

    // Open subtitle picker menu and verify tracks + Off + Load action
    simulateClickEvent(subToggle);
    await flushUi();
    await new Promise((resolve) => setTimeout(resolve, 40));
    const menu = document.body.querySelector('.btn-menu');
    expect(menu).toBeTruthy();
    expect(menu.querySelector('.ckin__subtitles-option-off')?.textContent).toContain('Off');
    expect(menu.querySelector('.ckin__subtitles-option-track')?.textContent).toContain('French');
    expect(menu.querySelector('.ckin__subtitles-option-load')?.textContent).toContain('Load Subtitle');

    // Selecting Off disables the active track and updates toggle state
    simulateClickEvent(menu.querySelector('.ckin__subtitles-option-off'));
    expect(player.subtitlesController.getActiveTrackId()).toBeNull();
    expect(subToggle.dataset.active).toBe('false');
    expect(track.trackEl.default).toBe(false);

    // Cleanup disposes controller & revokes ObjectURLScope URLs
    player.cleanup();
    expect(revokeSpy).toHaveBeenCalledWith('blob:https://ugram.test/player-sub-1');
    expect(video.querySelectorAll('track')).toHaveLength(0);
  });
});
