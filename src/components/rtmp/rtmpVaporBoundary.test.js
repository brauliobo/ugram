import {existsSync, readFileSync} from 'node:fs';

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

  it('keeps every RTMP popup surface on the pure Vapor lifecycle', () => {
    const files = [
      'components/rtmp/adminPopup.js',
      'components/rtmp/RtmpStartStreamPopup.vue',
      'components/rtmp/recordPopup.js',
      'components/rtmp/RtmpRecordPopup.vue',
      'components/rtmp/outputDevicePopup.js',
      'components/rtmp/OutputDevicePopup.vue'
    ];
    const source = files.map(read).join('\n');
    expect(source).toContain('VueRegionMode.PURE_VAPOR');
    expect(source).not.toMatch(/solid-js|solid-js\/web|render\(|createSignal|<Show|<For/);
    expect(source).toContain('createVuePopup');
    expect(existsSync(`${process.cwd()}/src/components/rtmp/adminPopup.jsx`)).toBe(false);
    expect(existsSync(`${process.cwd()}/src/components/rtmp/recordPopup.jsx`)).toBe(false);
    expect(existsSync(`${process.cwd()}/src/components/rtmp/outputDevicePopup.jsx`)).toBe(false);
    expect(existsSync(`${process.cwd()}/src/components/rtmp/rtmpData.jsx`)).toBe(false);
    expect(existsSync(`${process.cwd()}/src/components/rtmp/adminStreamPopup.jsx`)).toBe(false);
  });
});
