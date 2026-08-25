import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const root = process.cwd();
const read = (file) => readFileSync(`${root}/src/components/${file}`, 'utf8');

describe('community dialog Vapor boundary', () => {
  it('keeps the live dialog projection and avatar mounts framework-neutral', () => {
    const sources = [
      read('communities/communityDialog.js'),
      read('communities/communityAvatarElement.js'),
      read('communities/communityChildBadge.js')
    ].join('\n');
    expect(sources).toContain('VueRegionMode.PURE_VAPOR');
    expect(sources).not.toMatch(/solid-js|solid-js\/web|createRoot|createEffect|\.jsx/);
  });

  it('renders the child badge through a pure Vapor Pug component', () => {
    const source = read('communities/CommunityChildBadge.vue');
    expect(source).toContain('<script setup vapor>');
    expect(source).toContain('<template lang="pug">');
    expect(source).not.toMatch(/solid-js|createApp|createVaporApp|vaporInteropPlugin/);
    expect(source).toContain('data-dialog-list-action="true"');
  });

  it('keeps static-dead Solid dialog/avatar owners outside the live bridge', () => {
    [
      'communities/communityAvatarElement.jsx',
      'communities/communityChildBadge.jsx',
      'communities/communityDialog.jsx'
    ].forEach((file) => expect(existsSync(`${root}/src/components/${file}`)).toBe(true));
  });
});
