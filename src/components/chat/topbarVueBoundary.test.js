import {readFileSync} from 'node:fs';
import {mountChatTopbarShell} from '@components/chat/topbarVue';
import {createTopbarShellModel} from '@components/chat/topbarShellModel';
import I18n from '@lib/langPack';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('chat topbar Vue source boundary', () => {
  it('compiles the native Vue/Pug topbar shell', async() => {
    const module = await import('@/vue/chat/ChatTopbarShell.vue');
    expect(module.default).toBeTruthy();
    expect(read('../../vue/chat/ChatTopbarShell.vue')).toContain('<template lang="pug">');
  });

  it('retains the shared title, status, plates, pinned, search, and menu contracts', () => {
    const source = read('./topbar.js');
    for(const contract of [
      'wrapPeerTitle',
      'setPeerStatus',
      'createTopbarPlates',
      'createChatPinnedMessage',
      'this.chat.initSearch()',
      'ButtonMenuToggle'
    ]) {
      expect(source).toContain(contract);
    }
    expect(source).toContain('this.chat.removeEventListener(\'setPeer\', this.onChatSetPeer)');
    expect(source).toContain('getTopbarIdentity(this.chat)');
    expect(source).not.toContain('pinnedMessageSetupForPeerId');
  });

  it('keeps the topbar owner free of direct Solid and registry ownership', () => {
    const source = read('./topbar.js');
    expect(source).not.toMatch(/solid-js|solidJsTabs|@helpers\/solid|@lib\/solidjs/);
    expect(source).not.toMatch(/\b(?:createRoot|createEffect|untrack)\b/);
    expect(source).not.toMatch(/\b(?:AppEditContactTab|AppAdminRecentActionsTab)\b/);
    expect(source).toContain('createChatTopbarNavigation');
    expect(source).toContain('getHistoryStorageAccessor');
  });

  it('imports and re-exports shared topbar tab constructors from the neutral owner', () => {
    const registry = read('../solidJsTabs/tabs.js');
    const navigation = read('../vueTabs/chatTopbarNavigation.js');
    expect(registry).toContain('import {AppAdminRecentActionsTab, AppEditContactTab} from \'@components/vueTabs/chatTopbarNavigation\'');
    expect(registry).toContain('export {AppAdminRecentActionsTab, AppEditContactTab} from \'@components/vueTabs/chatTopbarNavigation\'');
    expect(navigation.match(/export const AppAdminRecentActionsTab/g)).toHaveLength(1);
    expect(navigation.match(/export const AppEditContactTab/g)).toHaveLength(1);
    expect(registry).not.toMatch(/export const (?:AppAdminRecentActionsTab|AppEditContactTab)/);
  });

  it('keeps the Vue shell free of manager and framework-specific domain access', () => {
    const source = [
      '../../vue/chat/ChatTopbarShell.vue',
      './topbarShellModel.js',
      './topbarVue.js'
    ].map(read).join('\n');
    expect(source).not.toMatch(/solid-js|rootScope|app[A-Z][A-Za-z]+Manager|invokeApi/);
    expect(source).toContain('button.chat-info.chat-info-button');
    expect(source).toContain('data-testid="chat-topbar-actions"');
    expect(source).not.toContain('|| document.createElement(\'div\')');
  });

  it('exposes semantic live shell refs and unmounts after its root is moved', () => {
    const activateBack = vi.fn();
    const activateProfile = vi.fn();
    const shell = mountChatTopbarShell({
      isPreview: false,
      model: createTopbarShellModel({activateBack, activateProfile})
    });
    document.body.append(shell.container);

    expect(shell.btnBack).toBeInstanceOf(HTMLButtonElement);
    expect(shell.chatInfo).toBeInstanceOf(HTMLButtonElement);
    expect(shell.btnBack.getAttribute('aria-label')).toBe(I18n.format('StarsRating.Back', true));
    expect(shell.chatInfo.getAttribute('aria-label')).toBe(I18n.format('Info', true));
    expect(shell.chatUtils.isConnected).toBe(true);
    expect(shell.floatingPlatesWrapper.isConnected).toBe(true);

    shell.chatInfo.click();
    shell.btnBack.click();
    expect(activateProfile).toHaveBeenCalledOnce();
    expect(activateBack).toHaveBeenCalledOnce();

    const container = shell.container;
    shell.destroy();
    expect(container.isConnected).toBe(false);
    expect(document.querySelector('[data-testid="chat-topbar"]')).toBeNull();
  });

  it('keeps preview compatibility refs explicit but detached', () => {
    const shell = mountChatTopbarShell({
      isPreview: true,
      model: createTopbarShellModel({activateBack() {}, activateProfile() {}})
    });
    document.body.append(shell.container);

    expect(shell.btnBack.getAttribute('aria-label')).toBe(I18n.format('Close', true));
    expect(shell.chatUtils).toBeInstanceOf(HTMLElement);
    expect(shell.floatingPlatesWrapper).toBeInstanceOf(HTMLElement);
    expect(shell.chatUtils.isConnected).toBe(false);
    expect(shell.floatingPlatesWrapper.isConnected).toBe(false);
    expect(shell.container.querySelector('.chat-utils')).toBeNull();
    expect(shell.container.querySelector('.topbar-floating-plates')).toBeNull();

    shell.destroy();
  });
});
