import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('passkeys Vue boundary', () => {
  it('has no legacy privacy navigation bridge', () => {
    expect(existsSync(new URL('./privacyAndSecurityBridge.js', import.meta.url))).toBe(false);
  });

  it('routes Vue consumers through the neutral controller and composable', () => {
    const privacy = read('./PrivacyAndSecurityTab.vue');
    const passkeys = read('./PasskeysTab.vue');
    const navigation = read('./privacyAndSecurityNavigation.js');
    expect(privacy).toContain('createPasskeysController');
    expect(privacy).toContain('navigationController.openPasskeys(passkeysController)');
    expect(privacy).not.toContain('tab.openPasskeys');
    expect(navigation).toContain('openPasskeys(controller)');
    expect(passkeys).toContain('usePasskeys');
    expect(passkeys).not.toContain('createManagerAccess');
    expect(passkeys).not.toContain('rootScope');
    expect(passkeys).not.toContain('accountManager.deletePasskey');
  });
});
