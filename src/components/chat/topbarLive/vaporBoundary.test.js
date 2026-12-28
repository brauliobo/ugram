import {readFileSync} from 'node:fs';
import {vi} from 'vitest';

vi.mock('@/vue', () => ({
  mountVueRegion: vi.fn(() => ({unmount: vi.fn()})),
  VueRegionMode: {PURE_VAPOR: 'pure-vapor'}
}));
vi.mock('@lib/appImManager', () => ({default: {joinLiveStream: vi.fn()}}));
vi.mock('./TopbarLive.vue', () => ({default: {}}));
vi.mock('./controller', () => ({
  createChatLivePlateController: vi.fn(() => ({
    dispose: vi.fn(),
    getSnapshot: () => ({}),
    setPeerId: vi.fn(),
    subscribe: () => () => {}
  }))
}));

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

  it('provides the live host through the plate render slot', () => {
    const container = read('components/chat/topbarLive/container.js');
    expect(container).toMatch(/const host = document\.createElement\('div'\);[\s\S]+render: \(\) => host/);
  });

  it('mounts and destroys the live region through the native plate', async() => {
    const {default: createChatLivePlate} = await import('./container');
    const topbar = {setFloating: vi.fn()};
    const plate = createChatLivePlate(topbar, {peerId: 1}, {});

    const host = plate.container.querySelector('[data-vue-mount-owner="chat-live-plate"]');
    expect(host).not.toBeNull();
    expect(host.parentElement).toBe(plate.container);
    plate.destroy();
    expect(plate.container.isConnected).toBe(false);
  });
});
