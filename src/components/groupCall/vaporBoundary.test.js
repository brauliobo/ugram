import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const read = (file) => readFileSync(resolve(process.cwd(), file), 'utf8');

describe('group call Vapor boundary', () => {
  it('mounts the production popup through the pure Vapor region', () => {
    const boundary = read('src/components/groupCall/index.js');
    const controller = read('src/components/groupCall/controller.js');
    const model = read('src/components/groupCall/model.js');

    expect(boundary).toContain('mountVueRegion');
    expect(`${boundary}\n${controller}\n${model}`).not.toMatch(/solid-js|\.jsx|createApp|createVaporApp|renderComponent|__awaiter/);
  });

  it('renders the call surface as a Vapor SFC with a Pug template', () => {
    const source = read('src/vue/call/GroupCallPopup.vue');

    expect(source).toContain('<script setup vapor>');
    expect(source).toContain('<template lang="pug">');
    expect(source).not.toMatch(/solid-js|createApp|createVaporApp|__awaiter/);
  });
});
