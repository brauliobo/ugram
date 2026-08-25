import {readFileSync} from 'node:fs';

function read(path) {
  return readFileSync(`${process.cwd()}/src/${path}`, 'utf8');
}

describe('community forum native boundary', () => {
  it('mounts the community forum through a pure Vapor region', () => {
    const source = read('components/forumTab/communityForumTab.js');
    expect(source).toContain('mountVueRegion');
    expect(source).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(source).not.toMatch(/solid-js|\.jsx|\bmountVue\s*\(|createApp|createVaporApp|vaporInteropPlugin|renderComponent/);
  });

  it('keeps the forum surface and model framework-neutral', () => {
    const surface = read('components/forumTab/CommunityForumSurface.vue');
    const model = read('components/forumTab/communityForumModel.js');
    expect(surface).toMatch(/^<script setup vapor>/);
    expect(`${surface}\n${model}`).not.toMatch(/solid-js|solid-js\/web|\bmountVue\s*\(|createApp|createVaporApp|vaporInteropPlugin|renderComponent/);
    expect(surface).toContain('community-forum-surface');
    expect(surface).toContain('data-testid="community-forum-pending"');
  });
});
