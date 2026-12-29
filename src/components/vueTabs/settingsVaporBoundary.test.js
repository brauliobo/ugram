import {existsSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {describe, expect, it} from 'vitest';
import {readSourceBundleEntries} from '@/tests/helpers/readSourceBundle';

const root = process.cwd();
const registryPath = resolve(root, 'src/components/solidJsTabs/tabs.js');
const registryEntries = readSourceBundleEntries(registryPath);
const registry = registryEntries.map(({source}) => source).join('\n');
const groupStickersNavigationPath = resolve(root, 'src/components/vueTabs/groupStickersNavigation.js');
const groupStickersNavigation = readFileSync(groupStickersNavigationPath, 'utf8');

const routeNames = [
  'AppPasscodeLockTab',
  'AppPasscodeEnterPasswordTab',
  'AppPrivacyMessagesTab',
  'AppDirectMessagesTab',
  'AppNotificationsTab',
  'AppEditProfileTab',
  'AppChatAutomationTab',
  'AppKeyboardShortcutsTab',
  'AppPasskeysTab',
  'AppChangeLoginEmailCodeTab',
  'AppChangeLoginEmailTab',
  'AppMessagesAutoDeleteTab',
  'AppArchiveSettingsTab',
  'AppGeneralSettingsTab',
  'AppChatBackgroundTab',
  'AppLanguageTab',
  'AppSpeakersAndCameraTab',
  'AppSettingsTab',
  'AppQuickReactionTab',
  'AppStickersAndEmojiTab',
  'AppChatFoldersTab',
  'AppPowerSavingTab',
  'AppBlockedUsersTab',
  'AppBackgroundColorTab',
  'AppPrivacyAboutTab',
  'AppPrivacyAddToGroupsTab',
  'AppPrivacyBirthdayTab',
  'AppPrivacyCallsTab',
  'AppPrivacyForwardMessagesTab',
  'AppPrivacyPhoneNumberTab',
  'AppPrivacyProfilePhotoTab',
  'AppPrivacySavedMusicTab',
  'AppPrivacyVoicesTab',
  'AppPrivacyLastSeenTab',
  'AppPrivacyGiftsTab',
  'AppActiveSessionsTab',
  'AppConnectedBotSessionTab',
  'AppActiveWebSessionsTab',
  'AppPrivacyAndSecurityTab',
  'AppTwoStepVerificationSetTab',
  'AppTwoStepVerificationTab',
  'AppTwoStepVerificationEnterPasswordTab',
  'AppTwoStepVerificationReEnterPasswordTab',
  'AppTwoStepVerificationHintTab',
  'AppTwoStepVerificationEmailTab',
  'AppTwoStepVerificationEmailConfirmationTab',
  'AppArchivedTab'
];

const removedOwners = [
  'src/components/saveButton.jsx',
  'src/components/sidebarLeft/tabs/settings.jsx',
  'src/components/sidebarLeft/tabs/notifications.jsx',
  'src/components/sidebarLeft/tabs/powerSaving.jsx',
  'src/components/sidebarLeft/tabs/archiveSettingsTab.jsx',
  'src/components/sidebarLeft/tabs/generalSettings.jsx',
  'src/components/sidebarLeft/tabs/passkeys.jsx',
  'src/components/sidebarLeft/tabs/ugramSettings.jsx',
  'src/components/sidebarLeft/tabs/privacy/privacyTab.jsx',
  'src/components/sidebarLeft/tabs/privacy/messages/tab.jsx',
  'src/components/sidebarLeft/tabs/privacy/messages/optionsSection.jsx',
  'src/components/sidebarLeft/tabs/privacy/messages/paidSettingsSection.jsx',
  'src/components/sidebarLeft/tabs/privacy/messages/starsRangeInput.jsx',
  'src/components/sidebarLeft/tabs/privacy/messages/appearZoomTransition.jsx',
  'src/components/sidebarLeft/tabs/privacy/messages/useSaveSettings.js',
  'src/components/sidebarLeft/tabs/privacy/messages/useSettings.js',
  'src/components/sidebarLeft/tabs/privacy/messages/useStateStore.js',
  'src/components/sidebarLeft/tabs/privacy/messages/useStarsCommissionAndWithdrawalPrice.js'
];

function read(file) {
  return readFileSync(resolve(root, file), 'utf8');
}

function findRoute(name) {
  const pattern = new RegExp(`export const ${name} = [\\s\\S]*?(?=export const |$)`);
  for(const entry of registryEntries) {
    const match = pattern.exec(entry.source)?.[0];
    if(!match) {
      continue;
    }
    const helperName = match.match(/^export const \w+ = (create[A-Za-z]+Tab)\(/)?.[1];
    if(helperName) {
      const helperMatch = new RegExp(`function ${helperName}\\([\\s\\S]*?\\n\\}`).exec(entry.source)?.[0] || '';
      return {file: entry.file, block: `${helperMatch}\n${match}`};
    }
    return {file: entry.file, block: match};
  }
  return {file: registryPath, block: ''};
}

function routeBlock(name) {
  return findRoute(name).block;
}

function resolveVueImport(importer, specifier) {
  let file;
  if(specifier.startsWith('@components/')) {
    file = resolve(root, 'src/components', specifier.slice('@components/'.length));
  } else if(specifier.startsWith('@/')) {
    file = resolve(root, 'src', specifier.slice(2));
  } else {
    file = resolve(dirname(importer), specifier);
  }
  return file.endsWith('.vue') ? file : `${file}.vue`;
}

function collectVueGraph() {
  const roots = [];
  for(const name of routeNames) {
    const {file, block} = findRoute(name);
    expect(block, name).toContain('vapor: true');
    const specifier = block.match(/getComponentModule:\s*\(\)\s*=>\s*import\(['"]([^'"]+)['"]\)/)?.[1];
    expect(specifier, name).toBeTruthy();
    roots.push(resolveVueImport(file, specifier));
  }
  expect(groupStickersNavigation).toContain('vapor: true');
  const groupSpecifier = groupStickersNavigation.match(/getComponentModule:\s*\(\)\s*=>\s*import\(['"]([^'"]+)['"]\)/)?.[1];
  expect(groupSpecifier).toBeTruthy();
  roots.push(resolveVueImport(groupStickersNavigationPath, groupSpecifier));

  const graph = new Set();
  const pending = [...roots];
  while(pending.length) {
    const file = pending.shift();
    if(graph.has(file)) continue;
    expect(existsSync(file), file).toBe(true);
    graph.add(file);
    const source = readFileSync(file, 'utf8');
    for(const match of source.matchAll(/(?:from\s+|import\s*\()['"]([^'"]+\.vue)['"]/g)) {
      pending.push(resolveVueImport(file, match[1]));
    }
  }
  return graph;
}

describe('settings family pure Vapor boundary', () => {
  it('registers every reachable settings route with the explicit pure-Vapor mode', () => {
    const scaffold = read('src/components/vueTabs/scaffoldVueTab.js');
    expect(scaffold).toContain("import {mountVueRegion, VueRegionMode} from '@/vue'");
    expect(scaffold).toContain('mountVueRegion({');
    expect(scaffold).toContain('mode: vapor ? VueRegionMode.PURE_VAPOR : VueRegionMode.VAPOR_WITH_VDOM');
    for(const name of routeNames) expect(routeBlock(name), name).toContain('vapor: true');
    expect(groupStickersNavigation).toContain('vapor: true');
  });

  it('keeps the computed transitive rendered graph native Vue 3 Vapor and Pug', () => {
    const graph = collectVueGraph();
    expect(graph.size).toBeGreaterThan(60);
    for(const file of graph) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).toMatch(/^<script setup vapor(?:>|\s)/);
      expect(source, file).toContain('<template lang="pug">');
      expect(source, file).not.toMatch(/solid-js|\.jsx\b|\b(?:createApp|createVaporApp|mountVue|renderComponent|vaporInteropPlugin)\b/);
    }
  });

  it('has no production references to superseded settings Solid owners', () => {
    const productionSources = [
      registry,
      groupStickersNavigation,
      read('src/components/vueTabs/PrivacyMessagesTab.vue'),
      read('src/components/vueTabs/PowerSavingTab.vue'),
      read('src/components/vueTabs/PasskeysTab.vue')
    ].join('\n');
    expect(productionSources).not.toMatch(/sidebarLeft\/tabs\/(?:settings|notifications|powerSaving|archiveSettingsTab|generalSettings|passkeys|ugramSettings)\.(?:jsx|tsx)/);
    expect(productionSources).not.toMatch(/sidebarLeft\/tabs\/privacy\/messages\/(?:tab|optionsSection|paidSettingsSection|starsRangeInput|appearZoomTransition)\.jsx/);
    expect(productionSources).not.toMatch(/@components\/(?:saveButton)/);
    for(const file of removedOwners) expect(existsSync(resolve(root, file)), file).toBe(false);
  });
});
