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
    'src/vue/call/CallAvatar.vue',
    'src/vue/call/CallCameraSection.vue',
    'src/vue/call/CallSettingsPopup.vue',
    'src/vue/call/MicrophoneLevelMeter.vue',
    'src/vue/call/PrivateCallPopup.vue'
  ])('compiles %s as a Vapor component with a Pug template', (file) => {
    const source = read(file);

    expect(source).toContain('<script setup vapor>');
    expect(source).toContain('<template lang="pug">');
    expect(source).not.toMatch(/solid-js|createApp|createVaporApp|__awaiter/);
  });

  it('keeps the active private-call boundary free of legacy renderers', () => {
    const boundary = read('src/components/call/index.js');
    const controller = read('src/components/call/privateCallController.js');

    expect(boundary).toContain('mountVueRegion');
    expect(`${boundary}\n${controller}`).not.toMatch(/solid-js|\.jsx|createApp|createVaporApp|renderComponent|__awaiter/);
  });
});
