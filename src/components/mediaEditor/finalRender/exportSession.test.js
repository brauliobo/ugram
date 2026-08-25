import {readFileSync} from 'node:fs';
import {describe, expect, it, vi} from 'vitest';
import {createExportLifecycle, EXPORT_CANCELED} from './exportLifecycle';
import {createMediaEditorExportSession} from './exportSession';

function createInput() {
  const stickerSource = document.createElement('canvas');
  const stickerContainer = document.createElement('div');
  stickerContainer.append(stickerSource);
  return {
    canImageResultInGIF: true,
    dontCreatePreview: false,
    editorState: {
      brushCanvas: document.createElement('canvas'),
      canvasSize: [800, 600],
      currentTab: 'crop',
      finalTransform: {flip: [1, 1], rotation: 0, scale: 2, translation: [10, 20]},
      imageCanvas: document.createElement('canvas'),
      mediaRatio: 4 / 3,
      pixelRatio: 2,
      renderingPayload: {media: {width: 1600}},
      stickersLayersInfo: {sticker: {container: stickerContainer}}
    },
    getMediaBlob: vi.fn(),
    hasModifications: true,
    imageQuality: 0.9,
    imageType: 'image/jpeg',
    isEditingForAvatar: false,
    isVideoAvatarMode: false,
    mediaSrc: 'blob:media',
    mediaState: {
      adjustments: {brightness: 10},
      brushDrawnLines: [{brush: 'pen', points: [[1, 2]], size: 4}],
      currentImageRatio: 1,
      resizableLayers: [{
        id: 'text',
        position: [5, 6],
        scale: 1,
        sticker: {file_reference: new Uint8Array([1, 2, 3])},
        textInfo: {size: 20},
        type: 'text'
      }],
      rotation: 0,
      scale: 1,
      translation: [0, 0],
      videoCropLength: 0.5,
      videoCropStart: 0.25,
      videoMuted: false,
      videoQuality: 720,
      videoThumbnailPosition: 0.4
    },
    mediaType: 'video',
    stickerSource
  };
}

describe('media editor export session', () => {
  it('isolates and freezes export data while retaining explicit runtime handles', () => {
    const input = createInput();
    const session = createMediaEditorExportSession(input);

    input.mediaState.adjustments.brightness = -30;
    input.mediaState.resizableLayers[0].position[0] = 999;
    input.mediaState.resizableLayers[0].sticker.file_reference[0] = 9;
    input.editorState.finalTransform.translation[0] = 999;

    expect(session.snapshot.media.adjustments.brightness).toBe(10);
    expect(session.snapshot.media.resizableLayers[0].position).toEqual([5, 6]);
    expect(session.snapshot.media.resizableLayers[0].sticker.file_reference).toEqual(new Uint8Array([1, 2, 3]));
    expect(session.snapshot.editor.finalTransform.translation).toEqual([10, 20]);
    expect(Object.isFrozen(session.snapshot)).toBe(true);
    expect(Object.isFrozen(session.snapshot.media.resizableLayers[0])).toBe(true);
    expect(session.runtime.imageCanvas).toBe(input.editorState.imageCanvas);
    expect(session.runtime.stickerSources.sticker).toBe(input.stickerSource);
    const [progress, setProgress] = session.createProgress();
    expect(progress()).toBe(0);
    setProgress(0.5);
    expect(progress()).toBe(0.5);
  });

  it('keeps production export modules free of framework and legacy context ownership', () => {
    const source = [
      './calcCodecAndBitrate.js',
      './constants.js',
      './createFinalResult.js',
      './createMp4VideoEncoder.js',
      './createStickerFrameByFrameRenderer.js',
      './drawStickerLayer.js',
      './drawTextLayer.js',
      './exportLifecycle.js',
      './exportSession.js',
      './generateVideoPreview.js',
      './getResultSize.js',
      './getResultTransform.js',
      './getScaledLayersAndLines.js',
      './getStickerSourceRatio.js',
      './imageStickerFrameByFrameRenderer.js',
      './lottieStickerFrameByFrameRenderer.js',
      './renderToActualVideo.js',
      './renderToImage.js',
      './renderToVideoGIF.js',
      './spawnAnimatedPreview.js',
      './types.js',
      './videoStickerFrameByFrameRenderer.js'
    ].map(path => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n');

    expect(source).not.toMatch(/solid-js|@components\/mediaEditor\/context|useMediaEditorContext/);
    expect(source).not.toMatch(/createApp|createVaporApp|mountVue|\.jsx|\b(?:h|render)\s*\(/);
  });

});

describe('media editor export lifecycle', () => {
  it('cancels pending work and cleans current and late resources exactly once', async() => {
    const lifecycle = createExportLifecycle();
    const cleanup = vi.fn();
    const lateCleanup = vi.fn();
    lifecycle.addCleanup(cleanup);
    const pending = lifecycle.race(new Promise(() => {}));

    lifecycle.cancel();
    lifecycle.cancel();
    lifecycle.addCleanup(lateCleanup);

    await expect(pending).rejects.toBe(EXPORT_CANCELED);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(lateCleanup).toHaveBeenCalledTimes(1);
  });

  it('runs registered cleanup in reverse ownership order after success', () => {
    const order = [];
    const lifecycle = createExportLifecycle();
    lifecycle.addCleanup(() => order.push('media'));
    lifecycle.addCleanup(() => order.push('encoder'));

    lifecycle.cleanup();
    lifecycle.cleanup();

    expect(order).toEqual(['encoder', 'media']);
  });

  it('cleans resources acquired after cancellation', () => {
    const lifecycle = createExportLifecycle();
    const lateCleanup = vi.fn();

    lifecycle.cancel();
    lifecycle.addCleanup(lateCleanup);

    expect(lateCleanup).toHaveBeenCalledOnce();
  });
});
