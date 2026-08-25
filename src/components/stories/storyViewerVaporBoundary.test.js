import fs from 'node:fs';
import path from 'node:path';

function read(file) {
  return fs.readFileSync(path.resolve(process.cwd(), 'src/components/stories', file), 'utf8');
}

describe('story viewer Vapor boundary', () => {
  it('mounts the viewer through the pure Vapor region contract', () => {
    const source = read('storyViewerMount.js');
    expect(source).toContain("import {mountVueRegion, VueRegionMode} from '@/vue';");
    expect(source).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(source).not.toMatch(/solid-js|solidJs|createApp|render\(/);
  });

  it('keeps the viewer surface and model free from legacy ownership', () => {
    const surface = read('StoryViewer.vue');
    const model = read('storyViewerModel.js');
    expect(surface).toContain('<script setup vapor>');
    expect(surface).toContain('lang="pug"');
    expect(`${surface}\n${model}`).not.toMatch(/solid-js|solidJs|\.jsx|mountVue\(/);
  });

  it('routes the My Stories action to the native viewer', () => {
    const source = fs.readFileSync(path.resolve(process.cwd(), 'src/components/solidJsTabs/tabs.js'), 'utf8');
    expect(source).toContain("import {openStoriesViewer} from '@components/stories/storyViewerMount';");
    expect(source).toContain('openStory: ({peerId, stories, index, target}) => openStoriesViewer');
    expect(source).not.toContain("import('@components/stories/viewer')");
  });
});
