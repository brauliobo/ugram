import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';

const root = process.cwd();
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

describe('chat group-call plate Vapor boundary', () => {
  it('keeps production roots free of Solid, JSX and direct Vue app factories', () => {
    const source = [
      'src/components/chat/topbarGroupCall/container.js',
      'src/components/chat/topbarGroupCall/controller.js',
      'src/vue/call/TopbarGroupCall.vue',
      'src/vue/call/StackedCallAvatars.vue'
    ].map(read).join('\n');

    expect(source).toContain('mountVueRegion');
    expect(source).not.toMatch(/solid-js|\.jsx|createApp|createVaporApp|renderComponent|__awaiter/);
    expect(read('src/vue/call/TopbarGroupCall.vue')).toContain('<script setup vapor>');
  });
});
