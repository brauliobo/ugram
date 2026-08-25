import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const read = (file) => readFileSync(resolve(process.cwd(), file), 'utf8');

describe('call Vapor boundaries', () => {
  it('mounts call settings through the pure Vapor region', () => {
    const boundary = read('src/components/call/settingsPopup.js');

    expect(boundary).toContain("import {mountVueRegion} from '@/vue';");
    expect(boundary).not.toMatch(/\bmountVue\b|createApp|createVaporApp|solid-js/);
  });

  it.each([
    'src/vue/call/CallCameraSection.vue',
    'src/vue/call/CallSettingsPopup.vue',
    'src/vue/call/MicrophoneLevelMeter.vue'
  ])('compiles %s as a Vapor component with a Pug template', (file) => {
    const source = read(file);

    expect(source).toContain('<script setup vapor>');
    expect(source).toContain('<template lang="pug">');
    expect(source).not.toMatch(/solid-js|createApp|createVaporApp|__awaiter/);
  });
});
