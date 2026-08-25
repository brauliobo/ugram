import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(resolve(process.cwd(), path), 'utf8');
const topbarCallSource = read('src/components/topbarCall.js');
const controllerSource = read('src/components/call/topbarController.js');
const plateSource = read('src/vue/call/TopbarCallPlate.vue');

describe('topbar call visibility', () => {
  it('does not expose call controls before an active call exists', () => {
    expect(topbarCallSource).toContain('pinned-container pinned-call hide');
    expect(controllerSource).toContain('visible: false');
    expect(plateSource).toContain('v-if="snapshot.muted !== undefined"');
  });

  it('reveals active calls and hides the plate after the call closes', () => {
    expect(controllerSource).toContain('visible: true');
    expect(topbarCallSource).toContain("container.classList.remove('hide')");
    expect(topbarCallSource).toContain("container.classList.add('hide')");
  });

  it('mounts the call plate through the native Vapor region owner', () => {
    expect(topbarCallSource).toContain("import {mountVueRegion} from '@/vue'");
    expect(topbarCallSource).toContain('mountVueRegion({');
    expect(topbarCallSource).not.toMatch(/\bmountVue\s*\(|createApp|vaporInteropPlugin/);
    expect(plateSource).toContain('<script setup vapor>');
  });
});
