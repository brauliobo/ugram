import {readFileSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';

const VUE_TABS_DIR = path.resolve('src/components/vueTabs');
const ROW_SCSS_PATH = path.resolve('src/scss/partials/_row.scss');

const AUDITED_SETTINGS_TABS = [
  'PrivacyAndSecurityTab.vue',
  'GeneralSettingsTab.vue',
  'NotificationsSettingsTab.vue',
  'DataStorageTab.vue',
  'StorageQuota.vue',
  'ChatFoldersTab.vue',
  'LanguageSettingsTab.vue',
  'ActiveSessionsTab.vue',
  'ActiveSessionRow.vue',
  'PowerSavingTab.vue',
  'ArchiveSettingsTab.vue',
  'QuickReactionTab.vue',
  'StickersAndEmojiTab.vue',
  'SpeakersAndCameraTab.vue',
  'UgramSettingsTab.vue',
  'KeyboardShortcutsTab.vue',
  'EditProfileTab.vue',
  'SettingsOverviewTab.vue'
];

function readTab(name) {
  return readFileSync(path.join(VUE_TABS_DIR, name), 'utf8');
}

function getPugTemplate(source) {
  const match = source.match(/<template lang="pug">([\s\S]*?)<\/template>/);
  return match ? match[1] : '';
}

function findNestedSubtitleInTitleRow(template) {
  const lines = template.split('\n');
  const violations = [];
  for(let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const titleRowMatch = line.match(/^(\s*)\.row-title-row\b/);
    if(!titleRowMatch) continue;
    const baseIndent = titleRowMatch[1].length;
    for(let j = i + 1; j < lines.length; j++) {
      const next = lines[j];
      if(!next.trim()) continue;
      const indent = next.match(/^(\s*)/)[1].length;
      if(indent <= baseIndent) break;
      if(/\.row-subtitle(?:-row)?\b/.test(next)) {
        violations.push({line: j + 1, text: next.trim()});
      }
    }
  }
  return violations;
}

describe('settings row layout regression', () => {
  it('ensures _row.scss aligns icons, full-width buttons, and right-side values', () => {
    const scss = readFileSync(ROW_SCSS_PATH, 'utf8');
    expect(scss).toMatch(/button\.row\s*\{[\s\S]*?width:\s*100%;[\s\S]*?text-align:\s*start;/);
    expect(scss).toMatch(/&-row\s*\{[\s\S]*?display:\s*flex;[\s\S]*?justify-content:\s*space-between;[\s\S]*?width:\s*100%;/);
    expect(scss).toMatch(/&-with-padding,\s*\n\s*&-with-icon\s*\{/);
    expect(scss).toContain('&-with-padding:not(.row-with-icon) .row-icon');
    expect(scss).not.toContain(':not(&-');
  });

  it('removes stray SessionsInfo heading and ClearOtherSessionsHelp caption from PrivacyAndSecurityTab', () => {
    const template = getPugTemplate(readTab('PrivacyAndSecurityTab.vue'));
    expect(template).not.toContain('SessionsInfo');
    expect(template).not.toContain('ClearOtherSessionsHelp');
    expect(template).toContain("t('PrivacyTitle')");
  });

  it('keeps PrivacyAndSecurityTab icon rows padded with right-aligned secondary values', () => {
    const template = getPugTemplate(readTab('PrivacyAndSecurityTab.vue'));
    const iconRows = template.match(/label\.row[^\n]*/g) || [];
    const privacyIconRows = iconRows.filter((line) => line.includes('row-with-icon'));
    expect(privacyIconRows.length).toBeGreaterThanOrEqual(8);
    for(const line of privacyIconRows) {
      expect(line).toContain('row-with-padding');
    }
    expect(findNestedSubtitleInTitleRow(template)).toEqual([]);
    expect(template.match(/\.row-title\.row-title-right\.row-title-right-secondary/g)?.length).toBeGreaterThanOrEqual(8);
  });

  it('prevents .row-subtitle from being nested inside .row-title-row across all audited Vue Settings tabs', () => {
    for(const tabName of AUDITED_SETTINGS_TABS) {
      const template = getPugTemplate(readTab(tabName));
      expect(findNestedSubtitleInTitleRow(template), tabName).toEqual([]);
    }
  });

  it('ensures every static .row-with-icon row across audited Vue Settings tabs includes .row-with-padding', () => {
    for(const tabName of AUDITED_SETTINGS_TABS) {
      const template = getPugTemplate(readTab(tabName));
      const lines = template.split('\n');
      for(let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if(/\.row(?:\.[a-z0-9_-]+)*\.row-with-icon\b/.test(line)) {
          expect(line, `${tabName}:${i + 1}`).toContain('row-with-padding');
        }
      }
    }
  });

  it('preserves Pure Vapor SFC boundaries across audited Vue Settings tabs', () => {
    for(const tabName of AUDITED_SETTINGS_TABS) {
      const source = readTab(tabName);
      expect(source, tabName).toContain('<script setup vapor>');
      expect(source, tabName).toContain('<template lang="pug">');
    }
  });
});
