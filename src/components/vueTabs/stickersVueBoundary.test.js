import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('sticker settings Vue boundary', () => {
  it('keeps every owned production surface native Vue with Pug', () => {
    [
      './GroupStickersTab.vue',
      './StickersAndEmojiTab.vue',
      './StickersTab.vue',
      './StickerMedia.vue',
      './StickerSetPreview.vue'
    ].forEach((path) => {
      const source = read(path);
      expect(source, path).toContain('<script setup>');
      expect(source, path).toContain('<template lang="pug">');
      expect(source, path).not.toMatch(/solid-js|@components\/popups\/stickers|@components\/wrappers\/sticker(?:SetThumb)?/);
    });
  });

  it('keeps list, media, and preview orchestration framework-neutral', () => {
    [
      './groupStickersModel.js',
      './stickerMediaController.js',
      './stickerSetPreviewController.js',
      './stickersAndEmojiController.js',
      './stickersController.js'
    ].forEach((path) => {
      expect(read(path), path).not.toMatch(/from ['"]vue['"]|solid-js|invokeApi/);
    });
  });

  it('routes all three owners through the Vue registry and removes the obsolete Solid settings owner', () => {
    const registry = read('../solidJsTabs/tabs.js');
    expect(registry).toContain("import('../vueTabs/StickersAndEmojiTab.vue')");
    expect(registry).toContain("import('../vueTabs/GroupStickersTab.vue')");
    expect(registry).toContain("import('../vueTabs/StickersTab.vue')");
    expect(existsSync(new URL('../sidebarLeft/tabs/stickersAndEmoji.jsx', import.meta.url))).toBe(false);
  });

  it('leaves the shared recent and favorite sticker lists on their manager-backed owner', () => {
    const dropdown = read('../emoticonsDropdown/tabs/stickers.js');
    expect(dropdown).toContain("title: 'FavoriteStickers'");
    expect(dropdown).toContain('getFavedStickersStickers()');
    expect(dropdown).toContain('getRecentStickersStickers()');
  });
});
