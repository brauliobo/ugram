import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('Chat Automation Vue boundary', () => {
  it('owns settings, rows, chat plate, and connection reviews with Vue and Pug', () => {
    const sources = [
      './ChatAutomationTab.vue',
      './ChatAutomationBotRow.vue',
      '../../vue/chat/ChatAutomationPlate.vue',
      './BotConnectionReviewSuggestion.vue'
    ].map(read);
    sources.forEach((source) => {
      expect(source).toMatch(/<script setup(?: vapor)?>/);
      expect(source).toContain('<template lang="pug">');
    });
  });

  it('has no reverse-Solid bridge or dynamic registry ownership', () => {
    const tab = read('./ChatAutomationTab.vue');
    const registry = readFileOrBundle('src/components/solidJsTabs/tabs.js');
    const editProfile = read('./EditProfileTab.vue');
    expect(existsSync(new URL('./chatAutomationBridge.js', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../chat/chatAutomation.jsx', import.meta.url))).toBe(false);
    expect(tab).not.toMatch(/solid-js|\brender\s*\(|primitives|LegacyBridge|solidJsTabs/);
    expect(registry).not.toContain('createChatAutomationLegacyBridge');
    expect(registry).toContain('createChatAutomationRecipientsPayload');
    expect(editProfile).not.toContain("import('@components/solidJsTabs/tabs')");
    expect(editProfile).toContain('props.navigation.openChatAutomation');
  });

  it('keeps manager mutations in neutral controllers and manager abstractions', () => {
    const model = read('./chatAutomationModel.js') +
      read('./chatAutomationConnectionReviewModel.js') +
      read('../chat/chatAutomationPlateModel.js');
    expect(model).not.toMatch(/from ['"]vue['"]|solid-js|invokeApi/);
    expect(model).toContain('appBusinessManager.updateConnectedBot');
    expect(model).toContain('appBusinessManager.confirmBotConnection');
    expect(model).toContain('appBusinessManager.toggleConnectedBotPaused');
  });

  it('renders connection reviews through Vue inside the shared suggestion host', () => {
    const pending = read('../sidebarLeft/PendingSuggestionHost.vue');
    const mountOwner = read('../sidebarLeft/pendingSuggestion.js');
    expect(pending).toContain('mountChatAutomationConnectionReview');
    expect(mountOwner).toContain('VueRegionMode.PURE_VAPOR');
    expect(pending).not.toMatch(/PeerTitleTsx|confirmBotConnection|rejectBotConnection/);
  });
});
