import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('Shared Folder Vue boundary', () => {
  it('owns the complete production surface with native Vue and Pug', () => {
    const source = read('./SharedFolderTab.vue');
    expect(source).toContain('<script setup vapor>');
    expect(source).toContain('<template lang="pug">');
    expect(source).toContain('SharedFolderPeerRow');
    expect(source).toContain('FolderTitle');
    expect(source).toContain('shared-folder-invite-link');
    expect(source).toContain('shared-folder-load-error');
  });

  it('removes selector, dialog, and invite-link bridge ownership from production', () => {
    const source = read('./SharedFolderTab.vue') + read('./SharedFolderPeerRow.vue');
    const registry = read('../solidJsTabs/tabs.js');
    expect(source).not.toMatch(/props\.bridge|AppSelectPeers|appDialogsManager|SettingSection|new\s+InviteLink/);
    expect(source).not.toMatch(/solid-js|document\.createElement|replaceChildren|\.append\s*\(/);
    expect(registry).not.toContain('sharedFolderBridge');
    expect(existsSync(new URL('./sharedFolderBridge.js', import.meta.url))).toBe(false);
  });

  it('keeps manager mutations and interaction actions framework-neutral', () => {
    expect(read('./sharedFolderModel.js')).not.toMatch(/from ['"]vue['"]|solid-js|invokeApi/);
    expect(read('./sharedFolderActions.js')).not.toMatch(/from ['"]vue['"]|solid-js/);
    expect(read('./SharedFolderPeerRow.vue')).toContain('SessionAvatar');
    expect(read('./SharedFolderPeerRow.vue')).toContain('SessionPeerTitle');
  });
});
