import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const root = process.cwd();
const read = (file) => readFileOrBundle(file);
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
    const helperStart = registry.indexOf('function createAutoDownloadTab');
    const helperEnd = registry.indexOf('export const AppNotificationsTab', helperStart);
    const helper = registry.slice(helperStart, helperEnd);
    const routesStart = registry.indexOf('export const AppAutoDownloadPhotoTab');
    const routes = registry.slice(routesStart);

    expect(helper).toContain('vapor: true');
    expect(helper).toContain("import('@components/vueTabs/AutoDownloadSettingsTab.vue')");
    expect(routes).toContain("export const AppAutoDownloadPhotoTab = createAutoDownloadTab('AutoDownloadPhotos', 'photo');");
    expect(routes).toContain("export const AppAutoDownloadVideoTab = createAutoDownloadTab('AutoDownloadVideos', 'video');");
    expect(routes).toContain("export const AppAutoDownloadFileTab = createAutoDownloadTab('AutoDownloadFiles', 'file');");
    expect(routes).toContain('export const AppDataAndStorageTab = scaffoldVueTab({');
    expect(routes).toContain('vapor: true');
    expect(routes).toContain("import('@components/vueTabs/DataStorageTab.vue')");
    expect(helper + routes).not.toMatch(/dataAndStorage\/(?:index|storageQuota)|\.jsx\b|\bmountVue\b/);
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
      'src/components/solidJsTabs/providedTabs.js'
    ].map(read).join('\n');
    expect(registrySources).not.toMatch(/dataAndStorage\/(?:index|storageQuota)/);
  });
});
