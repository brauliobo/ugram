import {existsSync, readFileSync, statSync} from 'node:fs';
import {dirname, extname, resolve} from 'node:path';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {mountChatTopbarShell} from '@components/chat/topbarVue';
import {createTopbarShellModel} from '@components/chat/topbarShellModel';
import I18n from '@lib/langPack';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const root = resolve(dirname(new URL(import.meta.url).pathname), '../../..');

function resolveTopbarOwnedImport(specifier, importer) {
  let path;
  if(specifier === '@/vue') {
    path = resolve(root, 'src/vue/index');
  } else if(specifier.startsWith('@/vue/')) {
    path = resolve(root, 'src/vue', specifier.slice('@/vue/'.length));
  } else if(specifier.startsWith('@components/vueTabs/')) {
    path = resolve(root, 'src/components/vueTabs', specifier.slice('@components/vueTabs/'.length));
  } else if(specifier.startsWith('.')) {
    path = resolve(dirname(importer), specifier);
  } else {
    return;
  }
  if(existsSync(path) && statSync(path).isFile()) return path;
  return ['.js', '.vue', '.ts', '.tsx', '.jsx', '/index.js'].map((extension) => path + extension).find(existsSync);
}

function collectTopbarOwnedProductionGraph() {
  const pending = [resolve(root, 'src/components/vueTabs/chatTopbarNavigation.js')];
  const visited = new Set();
  while(pending.length) {
    const path = pending.pop();
    if(visited.has(path)) continue;
    if(visited.size >= 64) throw new Error('Chat topbar ownership traversal exceeded 64 modules');
    visited.add(path);
    const source = readFileSync(path, 'utf8');
    for(const match of source.matchAll(/(?:from\s+|import\()['"]([^'"]+)['"]/g)) {
      const dependency = resolveTopbarOwnedImport(match[1], path);
      if(dependency) pending.push(dependency);
    }
  }
  return visited;
}

describe('chat topbar Vue source boundary', () => {
  it('compiles the native Vue/Pug topbar shell', async() => {
    const module = await import('@/vue/chat/ChatTopbarShell.vue');
    expect(module.default).toBeTruthy();
    expect(read('../../vue/chat/ChatTopbarShell.vue')).toContain('<template lang="pug">');
  });

  it('compiles the native Vue/Pug User Permissions tab', () => {
    const path = '../vueTabs/UserPermissionsTab.vue';
    const parsed = parse(read(path), {filename: path});
    expect(parsed.errors).toEqual([]);
    const template = parsed.descriptor.template;
    expect(template.lang).toBe('pug');
    const compiled = compileTemplate({
      filename: path,
      id: path,
      preprocessLang: template.lang,
      source: template.content
    });
    expect(compiled.errors).toEqual([]);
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
    expect(source).toContain('isPreview: !!this.chat.isPreview');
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

  it('keeps the bounded topbar production ownership graph transitively free of Solid rendering', () => {
    const paths = [...collectTopbarOwnedProductionGraph()];
    const sources = paths.map((path) => readFileSync(path, 'utf8')).join('\n');
    expect(paths.map((path) => path.slice(root.length + 1))).toEqual(expect.arrayContaining([
      'src/components/vueTabs/chatTopbarNavigation.js',
      'src/components/vueTabs/userPermissionsNavigation.js',
      'src/components/vueTabs/UserPermissionsTab.vue',
      'src/components/vueTabs/userPermissionsModel.js'
    ]));
    expect(paths.every((path) => !path.includes('.test.'))).toBe(true);
    expect(paths.map(extname)).not.toContain('.jsx');
    expect(paths.map(extname)).not.toContain('.tsx');
    expect(sources).not.toMatch(/(?:from\s+|import\()['"](?:solid-js|@helpers\/solid|@lib\/solidjs|@components\/solidJsTabs)/);
    expect(sources).not.toMatch(/(?:from\s+|import\()['"][^'"]+\.(?:jsx|tsx)['"]/);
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

  it('mounts the shell through the pure Vapor region contract', () => {
    const source = read('./topbarVue.js');
    expect(source).toContain('mountVueRegion');
    expect(source).toContain('VueRegionMode.PURE_VAPOR');
    expect(source).not.toContain('mountVue({');
    expect(read('../../vue/chat/ChatTopbarShell.vue')).toContain('<script setup vapor>');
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
