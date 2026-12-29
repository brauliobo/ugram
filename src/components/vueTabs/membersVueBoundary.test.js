import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const read = (file) => fs.readFileSync(path.resolve(__dirname, file), 'utf8');
const tabs = ['./AddMembersTab.vue', './ChatMembersTab.vue', './IncludedChatsTab.vue'];
const forbidden = /AppSelectPeers|participantsSelector|appDialogsManager|SettingSection|ButtonCorner|CheckboxField|invokeApi/;

describe('member tabs Vue boundary', () => {
  it('renders all three tabs through the reusable native Vue selector', () => {
    tabs.forEach((file) => {
      const source = read(file);
      expect(source).toContain('PeerSelector');
      expect(source).not.toMatch(forbidden);
    });
    const row = read('./PeerSelectorRow.vue');
    expect(row).toContain('SessionAvatar');
    expect(row).toContain('getUserStatusString');
    expect(row).toContain('Peer.Status.Subscribers');
    expect(row).not.toContain('getChatMembersString');
    expect(read('./PeerSelector.vue')).toContain('lang="pug"');
  });

  it('keeps selectors reactive to language changes and disposes their subscriptions', () => {
    ['./PeerSelector.vue', './PeerSelectorRow.vue'].forEach((file) => {
      const source = read(file);
      expect(source).toContain('i18n.subscribe');
      expect(source).toContain('lifecycle.dispose()');
    });
  });

  it('shows retryable member loading failures and avoids eager popup imports', () => {
    const members = read('./ChatMembersTab.vue');
    expect(members).toContain('chat-members-loading');
    expect(members).toContain('chat-members-error');
    expect(members).toContain('chat-members-retry');
    expect(read('./IncludedChatsTab.vue')).not.toMatch(/^import .*@components\/popups\//m);
  });

  it('keeps registry wiring on Vue components', () => {
    const registry = readFileOrBundle('src/components/solidJsTabs/tabs.js');
    expect(registry).toContain("import('../vueTabs/AddMembersTab.vue')");
    expect(registry).toContain("import('@components/vueTabs/ChatMembersTab.vue')");
    expect(registry).toContain("import('@components/vueTabs/IncludedChatsTab.vue')");
  });
});
