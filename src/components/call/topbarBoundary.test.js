import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';

const read = (relativePath) => fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('shared call topbar Vapor boundary', () => {
  it('uses a framework-neutral controller behind one pure Vapor mount', () => {
    const source = [
      'src/components/topbarCall.js',
      'src/components/call/topbarController.js',
      'src/components/call/topbarModel.js',
      'src/vue/call/TopbarCallPlate.vue'
    ].map(read).join('\n');

    expect(source).toContain('mountVueRegion');
    expect(source).not.toMatch(/solid-js|\.jsx|createApp|createVaporApp|renderComponent|__awaiter/);
    expect(read('src/vue/call/TopbarCallPlate.vue')).toContain('<script setup vapor>');
  });
});
