import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const resolve = (file) => path.resolve(__dirname, file);
const read = (file) => fs.readFileSync(resolve(file), 'utf8');

describe('privacy profile photo and quick reaction Vue boundary', () => {
  it('keeps both rendered owners native Vue with Pug and no Solid bridge', () => {
    ['./PrivacyProfilePhotoTab.vue', './QuickReactionTab.vue'].forEach((file) => {
      const source = read(file);
      expect(source).toContain('<template lang="pug">');
      expect(source).not.toMatch(/solid-js|\brender\s*\(|__awaiter|sidebarLeft\/tabs/);
    });
  });

  it('keeps state and actions framework-neutral', () => {
    ['./privacyProfilePhotoController.js', './quickReactionController.js', './quickReactionModel.js'].forEach((file) => {
      expect(read(file), file).not.toMatch(/from ['"]vue['"]|solid-js|invokeApi|__awaiter/);
    });
  });

  it('routes production tabs through Vue and removes zero-consumer Solid owners', () => {
    const registry = readFileOrBundle('src/components/solidJsTabs/tabs.js');
    expect(registry).toContain("import('@components/vueTabs/PrivacyProfilePhotoTab.vue')");
    expect(registry).toContain("import('@components/vueTabs/QuickReactionTab.vue')");
    expect(fs.existsSync(resolve('../sidebarLeft/tabs/privacy/profilePhoto.jsx'))).toBe(false);
    expect(fs.existsSync(resolve('../sidebarLeft/tabs/quickReaction.jsx'))).toBe(false);
  });

  it('uses accessible controls, explicit loading/error state, and RTL-aware layout', () => {
    const privacy = read('./PrivacyProfilePhotoTab.vue');
    const quick = read('./QuickReactionTab.vue');
    expect(privacy).toMatch(/button\.row/);
    expect(privacy).toContain(':aria-busy="snapshot.isLoading"');
    expect(privacy).toContain(':dir="isRTL ? \'rtl\' : \'ltr\'"');
    expect(quick).toContain('type="radio"');
    expect(quick).toContain('quick-reaction-error');
    expect(quick).toContain(':dir="isRTL ? \'rtl\' : \'ltr\'"');
  });
});
