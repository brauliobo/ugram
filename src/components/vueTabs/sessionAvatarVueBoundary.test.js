import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('SessionAvatar Vue boundary', () => {
  it('renders its production surface with native Vue and Pug', () => {
    const source = read('./SessionAvatar.vue');
    expect(source).toMatch(/<script setup(?: vapor)?>/);
    expect(source).toContain('<template lang="pug">');
    expect(source).toContain('img.avatar-photo.identity-circle__fill');
    expect(source).toContain('video.avatar-photo.avatar-video.identity-circle__fill');
    expect(source).toContain('span.avatar-abbreviation.identity-circle__content');
  });

  it('has no Solid renderer or compatibility avatar import', () => {
    const source = read('./SessionAvatar.vue');
    expect(source).not.toMatch(/solid-js|avatarNew|AvatarNewTsx|createRoot|append\s*\(|replaceChildren|document\.createElement/);
  });

  it('keeps peer and media orchestration framework-neutral', () => {
    const source = read('./sessionAvatarController.js');
    expect(source).not.toMatch(/from ['"]vue['"]|solid-js|invokeApi/);
    expect(source).toContain("listen('avatar_update'");
    expect(source).toContain("listen('peer_full_update'");
    expect(source).toContain('pinObjectURL');
  });
});
