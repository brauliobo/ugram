import {readFileSync} from 'node:fs';

function read(path) {
  return readFileSync(`${process.cwd()}/src/${path}`, 'utf8');
}

describe('live stream topbar native boundary', () => {
  it('uses a pure Vapor mount and neutral controller', () => {
    const container = read('components/chat/topbarLive/container.js');
    const surface = read('components/chat/topbarLive/TopbarLive.vue');
    const controller = read('components/chat/topbarLive/controller.js');
    expect(container).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(`${container}\n${surface}\n${controller}`).not.toMatch(/solid-js|solid-js\/web|createSignal|createEffect|createMemo|createResource/);
    expect(surface).toMatch(/^<script setup vapor>/);
  });
});
