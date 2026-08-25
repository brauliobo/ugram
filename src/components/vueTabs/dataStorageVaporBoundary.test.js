import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = process.cwd();
const read = file => readFileSync(resolve(root, file), 'utf8');
const components = [
  'src/components/vueTabs/AutoDownloadSettingsTab.vue',
  'src/components/vueTabs/DataStorageTab.vue',
  'src/components/vueTabs/StorageQuota.vue'
];
const neutralOwners = [
  'src/components/vueTabs/autoDownloadModel.js',
  'src/components/vueTabs/dataStorageModel.js',
  'src/components/vueTabs/storageQuotaModel.js',
  'src/vue/settings/storageQuotaController.js'
];

describe('Data and Storage pure Vapor ownership', () => {
  it('renders every owned route through Vapor and Pug without compatibility renderers', () => {
    const source = components.map(read).join('\n');

    expect(source.match(/<script setup vapor>/g)).toHaveLength(components.length);
    expect(source.match(/<template lang="pug">/g)).toHaveLength(components.length);
    expect(source).not.toMatch(/solid-js|\.jsx\b|\b(?:createApp|createVaporApp|mountVue|renderComponent|vaporInteropPlugin)\b|__awaiter/);
  });

  it('keeps calculations and cache actions framework neutral', () => {
    const source = neutralOwners.map(read).join('\n');

    expect(source).not.toMatch(/from ['"](?:vue|solid-js)|\.jsx\b|\b(?:createApp|createVaporApp|mountVue|renderComponent|vaporInteropPlugin)\b|__awaiter/);
    expect(source).toContain('minimalBlockingIterateResponses');
    expect(source).toContain('clearCacheStoragesByNames');
    expect(source).toContain('Promise.allSettled');
  });

  it('registers all four routes as pure Vapor leaves', () => {
    const registry = read('src/components/solidJsTabs/tabs.js');
    const start = registry.indexOf('export const AppAutoDownloadPhotoTab');
    const end = registry.indexOf('export const AppRemovedUsersTab', start);
    const routes = registry.slice(start, end);

    expect(routes.match(/vapor: true/g)).toHaveLength(4);
    expect(routes.match(/AutoDownloadSettingsTab\.vue/g)).toHaveLength(3);
    expect(routes).toContain('import(\'../vueTabs/DataStorageTab.vue\')');
    expect(routes).not.toMatch(/dataAndStorage\/(?:index|storageQuota)|\.jsx\b|\bmountVue\b/);
  });

  it('has no files or registry consumers for the removed Solid owners', () => {
    for(const file of [
      'src/components/sidebarLeft/tabs/dataAndStorage/index.jsx',
      'src/components/sidebarLeft/tabs/dataAndStorage/storageQuota.jsx'
    ]) {
      expect(existsSync(resolve(root, file))).toBe(false);
    }

    const registrySources = [
      'src/components/solidJsTabs/tabs.js',
      'src/components/solidJsTabs/providedTabs.js',
      'src/components/sidebarLeft/tabs/settings.jsx'
    ].map(read).join('\n');
    expect(registrySources).not.toMatch(/dataAndStorage\/(?:index|storageQuota)/);
  });
});
