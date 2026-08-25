import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const root = process.cwd();
const read = (file) => readFileSync(`${root}/src/components/${file}`, 'utf8');

describe('sidebar-left compatibility Vapor boundary', () => {
  it('mounts pending suggestions and authorization notices through pure Vapor', () => {
    const owners = [
      read('sidebarLeft/pendingSuggestion.js'),
      read('sidebarLeft/newAuthorization.js'),
      read('sidebarLeft/chatAutomationConnectionReview.js')
    ].join('\n');
    expect(owners).toContain('VueRegionMode.PURE_VAPOR');
    expect(owners).not.toMatch(/solid-js|solid-js\/web|createApp|createVaporApp|vaporInteropPlugin/);
  });

  it('keeps all migrated sidebar surfaces on Vue 3 Vapor and Pug', () => {
    [
      'sidebarLeft/PendingSuggestion.vue',
      'sidebarLeft/PendingSuggestionHost.vue',
      'sidebarLeft/NewAuthorization.vue',
      'sidebarLeft/AuthorizationPreventedPopup.vue',
      'vueTabs/BotConnectionReviewSuggestion.vue'
    ].forEach((file) => {
      const source = read(file);
      expect(source).toContain('<script setup vapor>');
      expect(source).toContain('<template lang="pug">');
      expect(source).not.toMatch(/from ['"]solid-js/);
    });
  });

  it('keeps static-dead legacy rendering owners outside the live bridge', () => {
    [
      'sidebarLeft/frozenSuggestion.jsx',
      'sidebarLeft/notificationsSuggestion.jsx',
      'sidebarLeft/passkeySetupSuggestion.jsx',
      'sidebarLeft/pendingSuggestionItem.jsx'
    ].forEach((file) => expect(existsSync(`${root}/src/components/${file}`)).toBe(true));
    expect(read('sidebarLeft/pendingSuggestion.jsx')).toMatch(/solid-js|createEffect|render\s*\(/);
    expect(read('sidebarLeft/newAuthorization.jsx')).toMatch(/solid-js|createEffect|render\s*\(/);
  });
});
