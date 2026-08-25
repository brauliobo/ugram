import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('passkeys Vue boundary', () => {
  it('keeps passkey state out of the Solid navigation bridge', () => {
    const bridge = read('./privacyAndSecurityBridge.js');
    expect(bridge).not.toContain('createStore');
    expect(bridge).not.toContain('solid-js');
    expect(bridge).toContain('.open(controller)');
  });

  it('routes Vue consumers through the neutral controller and composable', () => {
    const privacy = read('./PrivacyAndSecurityTab.vue');
    const passkeys = read('./PasskeysTab.vue');
    expect(privacy).toContain('createPasskeysController');
    expect(passkeys).toContain('usePasskeys');
    expect(passkeys).not.toContain('createManagerAccess');
    expect(passkeys).not.toContain('rootScope');
    expect(passkeys).not.toContain('accountManager.deletePasskey');
  });
});
