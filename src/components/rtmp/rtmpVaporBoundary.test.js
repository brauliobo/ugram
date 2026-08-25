import {readFileSync} from 'node:fs';

function read(path) {
  return readFileSync(`${process.cwd()}/src/${path}`, 'utf8');
}

describe('RTMP admin stream native boundary', () => {
  it('mounts the admin stream panel through a pure Vapor region', () => {
    const source = read('components/mediaViewer/rtmp.js');
    expect(source).toContain('mountVueRegion');
    expect(source).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(source).not.toMatch(/solid-js\/web|\brender\s*\(/);
    expect(source).not.toContain("@components/rtmp/adminStreamPopup'");
  });

  it('keeps the native panel and controller free of Solid ownership', () => {
    const surface = read('components/rtmp/AdminStreamPopup.vue');
    const data = read('components/rtmp/RtmpData.vue');
    const model = read('components/rtmp/adminStreamModel.js');
    expect(surface).toMatch(/^<script setup vapor>/);
    expect(`${surface}\n${data}\n${model}`).not.toMatch(/solid-js|solid-js\/web|createSignal|onMount\(/);
    expect(surface).toContain('rtmp-player-empty');
    expect(data).toContain('rtmp-data-row-item-show');
  });

  it('unmounts the panel through the neutral mount handle', () => {
    const base = read('components/mediaViewer/base.js');
    expect(base).toContain('this.adminPanelMount');
    expect(base).not.toContain('disposeSolid');
  });
});
