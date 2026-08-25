import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(resolve(path), 'utf8');

describe('media player Vue source boundary', () => {
  it('keeps every rendered speed and direct media island in Vue/Pug', () => {
    [
      'src/vue/chat/ChatAudioPlate.vue',
      'src/vue/media/PlaybackSpeedMenu.vue',
      'src/vue/media/PlaybackRateButton.vue',
      'src/vue/media/SpeedDragHandler.vue',
      'src/vue/media/QualityLevelsSwitchButton.vue',
      'src/vue/media/MediaPreview.vue'
    ].forEach((path) => expect(read(path)).toContain('<template lang="pug">'));
  });

  it('has no Solid ownership in the media player or chat audio boundary', () => {
    const source = [
      'src/lib/mediaPlayer/index.js',
      'src/lib/mediaPlayer/playbackRateButton.js',
      'src/lib/mediaPlayer/speedDragHandler.js',
      'src/lib/mediaPlayer/qualityLevelsSwitchButton.js',
      'src/lib/mediaPlayer/preview.js',
      'src/components/chat/audio.jsx',
      'src/components/chat/audioVue.js'
    ].map(read).join('\n');
    expect(source).not.toMatch(/solid-js|createSignal|\brender\s*\(/);
  });

  it('preserves manager-owned download, MediaSession, and object URL cleanup wiring', () => {
    const controller = read('src/components/appMediaPlaybackController.js');
    for(const action of ['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack']) {
      expect(controller).toContain(`${action}:`);
    }
    expect(controller).toContain('navigator.mediaSession.setActionHandler');
    expect(controller).toContain("rootScope.addEventListener('document_downloaded'");
    expect(controller).toContain('details.unpin = pinObjectURL(cacheContext.url)');
    expect(controller).toContain('details.unpin');
  });
});
