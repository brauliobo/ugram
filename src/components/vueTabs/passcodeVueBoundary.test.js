import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it, vi} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

vi.mock('@/vue/adapters', () => ({
  createAdapterLifecycle: vi.fn(),
  createAppSettingsAdapter: vi.fn(),
  createI18nAdapter: vi.fn(),
  createManagerAccess: vi.fn()
}));
vi.mock('@components/vueTabs/PasscodeLottie.vue', () => ({default: {}}));

describe('Passcode Vue boundary', () => {
  it('compiles every native passcode view', async() => {
    const [{default: lock}, {default: enter}, {default: select}] = await Promise.all([
      import('@components/vueTabs/PasscodeLockTab.vue'),
      import('@components/vueTabs/PasscodeEnterPasswordTab.vue'),
      import('@components/vueTabs/PasscodeInlineSelect.vue')
    ]);
    expect(lock).toBeTruthy();
    expect(enter).toBeTruthy();
    expect(select).toBeTruthy();
  });

  it('owns passcode settings and entry with native Vue and Pug', () => {
    const lock = read('./PasscodeLockTab.vue');
    const enter = read('./PasscodeEnterPasswordTab.vue');
    expect(lock).toMatch(/<script setup(?: vapor)?>/);
    expect(lock).toContain('<template lang="pug">');
    expect(enter).toContain('input#passcode-enter-input.input-field-input');
    expect(enter).toContain('passcode-enter-visibility');
    expect(enter).not.toMatch(/PasswordInputField|document\.createElement|\.append\s*\(/);
  });

  it('removes bridge ownership from production wiring', () => {
    const lock = read('./PasscodeLockTab.vue');
    const enter = read('./PasscodeEnterPasswordTab.vue');
    const registry = readFileOrBundle('src/components/solidJsTabs/tabs.js');
    expect(lock + enter + registry).not.toContain('passcodeActionsBridge');
    expect(lock + enter).not.toMatch(/solid-js|passcodeActions\.ready|passcodeActions\.dispose/);
    expect(existsSync(new URL('./passcodeActionsBridge.js', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../sidebarLeft/tabs/passcodeLock/mainTab.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../sidebarLeft/tabs/passcodeLock/enterPasswordTab.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../sidebarLeft/tabs/passcodeLock/shortcutBuilder.jsx', import.meta.url))).toBe(false);
    expect(registry).toContain("import {createAppSettingsContract} from '@lib/appSettingsContract';");
    expect(registry).toContain('const appSettingsContract = createAppSettingsContract();');
    expect(registry).toContain('setAppSettings: appSettingsContract.set');
    expect(registry).toContain('this.slider.sliceTabsUntilTab(AppPasscodeLockTab, this)');
  });

  it('keeps security actions framework-neutral without a lock-screen Solid hook', () => {
    const actions = read('../../lib/passcode/actions.js');
    expect(actions).not.toMatch(/solid-js|useLockScreenHotReloadGuard|from ['"]vue['"]/);
    expect(existsSync(new URL('../../lib/passcode/usePasscodeActions.js', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../../lib/solidjs/lockScreenHotReloadGuardProvider.jsx', import.meta.url))).toBe(false);
  });
});
