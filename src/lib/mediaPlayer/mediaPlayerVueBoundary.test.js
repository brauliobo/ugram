import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(resolve(path), 'utf8');
const entryRoots = [
  'src/lib/mediaPlayer/playbackRateButton.js',
  'src/lib/mediaPlayer/preview.js',
  'src/lib/mediaPlayer/qualityLevelsSwitchButton.js',
  'src/lib/mediaPlayer/speedDragHandler.js'
];
const sharedConsumerRoots = [
  'src/components/chat/audioVue.js'
];
const vaporComponents = [
  'src/vue/chat/ChatAudioPlate.vue',
  'src/vue/media/PlaybackSpeedMenu.vue',
  'src/vue/media/PlaybackRateButton.vue',
  'src/vue/media/SpeedDragHandler.vue',
  'src/vue/media/QualityLevelsSwitchButton.vue',
  'src/vue/media/MediaPreview.vue'
];

function compileVapor(path) {
  const source = read(path);
  const {descriptor, errors} = parse(source, {filename: path});
  const script = compileScript(descriptor, {id: path, vapor: true});
  const template = compileTemplate({
    filename: path,
    id: path,
    preprocessLang: descriptor.template.lang,
    source: descriptor.template.content,
    vapor: true
  });
  return {descriptor, errors, script, template};
}

describe('media player Vue source boundary', () => {
  it('keeps every rendered speed and direct media island in Vue/Pug', () => {
    vaporComponents.forEach((path) => expect(read(path)).toContain('<template lang="pug">'));
  });

  it('mounts every direct media-player root through the pure Vapor boundary', () => {
    const source = entryRoots.map(read).join('\n');

    expect(source.match(/mountVueRegion\s*\(/g)).toHaveLength(entryRoots.length);
    expect(source.match(/mode:\s*VueRegionMode\.PURE_VAPOR/g)).toHaveLength(entryRoots.length);
    expect(source).not.toMatch(/\bmountVue\s*\(|createApp|createVaporApp|vaporInteropPlugin/);
  });

  it('keeps shared media-player consumers under pure Vapor ownership', () => {
    const source = sharedConsumerRoots.map(read).join('\n');

    expect(source.match(/mountVueRegion\s*\(/g)).toHaveLength(sharedConsumerRoots.length);
    expect(source.match(/mode:\s*VueRegionMode\.PURE_VAPOR/g)).toHaveLength(sharedConsumerRoots.length);
  });

  it('compiles every active media-player descendant as Vapor from Pug', () => {
    vaporComponents.forEach((path) => {
      const {descriptor, errors, script, template} = compileVapor(path);

      expect(errors, path).toEqual([]);
      expect(Boolean(descriptor.scriptSetup), path).toBe(true);
      expect(script.content, path).toContain('__vapor: true');
      expect(template.errors, path).toEqual([]);
      expect(template.code, path).toContain('export function render');
    });
  });

  it('keeps the bounded production graph free of VDOM, Solid, and JSX descendants', () => {
    const source = [...entryRoots, ...sharedConsumerRoots, ...vaporComponents].map(read).join('\n');

    expect(source).not.toMatch(/solid-js|from\s*['"][^'"]+\.jsx['"]|\bmountVue\s*\(|createApp|createVaporApp|vaporInteropPlugin/);
  });

  it('has no Solid ownership in the media player or chat audio boundary', () => {
    const source = [
      'src/lib/mediaPlayer/index.js',
      ...entryRoots,
      'src/components/chat/audio.js',
      ...sharedConsumerRoots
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
