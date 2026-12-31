import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('Group Permissions Vue boundary', () => {
  it('owns every production section with native Vue and Pug', () => {
    const source = read('./GroupPermissionsTab.vue');
    expect(source).toContain('<script setup>');
    expect(source).toContain('<template lang="pug">');
    expect(source).toContain('GroupPermissionsRange');
    expect(source).toContain('GroupPermissionsExceptionRow');
    expect(source).toContain('group-permissions-field-');
    expect(source).toContain('group-permissions-paid-range');
    expect(source).toContain('group-permissions-booster-range');
    expect(source).toContain('group-permissions-convert');
  });

  it('removes reverse-Solid and imperative bridge ownership', () => {
    const source = read('./GroupPermissionsTab.vue') +
      read('./GroupPermissionsRange.vue') +
      read('./GroupPermissionsExceptionRow.vue');
    expect(source).not.toMatch(/solid-js|groupPermissionsBridges|ChatPermissions|RangeStepsSelector|appDialogsManager/);
    expect(source).not.toMatch(/import\(['"]@components\/solidJsTabs\/tabs['"]\)/);
    expect(existsSync(new URL('./groupPermissionsBridges.js', import.meta.url))).toBe(false);
  });

  it('keeps data and mutations behind backend services and a framework-neutral controller', () => {
    const model = read('./groupPermissionsModel.js');
    const registration = read('./groupPermissionsRegistration.js');
    const registry = readFileOrBundle('src/components/solidJsTabs/tabs.js');
    expect(model).not.toMatch(/from ['"]vue['"]|solid-js|invokeApi/);
    expect(model).toContain('createRestrictionPermissionFields');
    expect(model).toContain('editChatDefaultBannedRights');
    expect(registration).toContain('createAppGroupPermissionsVueTab');
    expect(registry).toContain('openPermissions: openUserPermissionsTab');
  });
});
