import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('privacy feature flows Vue boundary', () => {
  it('owns age verification, email setup, and passkey details with Vue and Pug', () => {
    const sources = [
      '../popups/AgeVerificationPopup.vue',
      './ChangeLoginEmailTab.vue',
      './ChangeLoginEmailCodeTab.vue',
      '../popups/PasskeyFeatureDetailsPopup.vue',
      './PasskeysTab.vue'
    ].map(read);

    for(const source of sources) {
      expect(source).toMatch(/<script setup>/);
      expect(source).toContain('<template lang="pug">');
      expect(source).not.toMatch(/solid-js|\brender\s*\(|I18nTsx|ButtonTsx|TransitionSliderTsx/);
    }
  });

  it('removes every reverse-Solid production edge reachable from Privacy', () => {
    const privacy = read('./PrivacyAndSecurityTab.vue');
    const passkeys = read('./PasskeysTab.vue');
    const registry = readFileOrBundle('src/components/solidJsTabs/tabs.js');
    const ageAction = read('../popups/ageVerification.js');
    const passkeyAction = read('../popups/passkey.js');

    expect(privacy).toContain("from '@components/vueTabs/emailPattern'");
    expect(privacy).not.toContain("from '@components/popups/emailSetup'");
    expect(privacy).not.toContain("@components/popups/ageVerification");
    expect(privacy).not.toContain("@components/popups/passkey");
    expect(privacy).not.toContain("@components/wrappers/mediaSpoiler");
    expect(privacy).toContain('props.actions.openAgeVerification()');
    expect(privacy).toContain('props.actions.openPasskeyDetails({');
    expect(registry).toContain('[PRIVACY_NAVIGATION_TARGETS.changeLoginEmail]: AppChangeLoginEmailTab');
    expect(registry).not.toContain("import('@components/sidebarLeft/tabs/changeLoginEmail')");
    expect(passkeys).toContain('props.openPasskeyDetails?.({controller: passkeysController})');
    expect(passkeys).not.toContain('@components/popups/passkey');
    expect(ageAction).toContain('AgeVerificationPopupContent');
    expect(passkeyAction).toContain('PasskeyFeatureDetailsPopup');
    expect(ageAction + passkeyAction).not.toMatch(/solid-js|appendSolid|featureDetails\.jsx/);
    expect(existsSync(new URL('../popups/ageVerification.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../popups/passkey.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../sidebarLeft/tabs/changeLoginEmail.jsx', import.meta.url))).toBe(false);
  });

  it('keeps mutations in backend services and neutral controllers', () => {
    const model = read('./emailSetupModel.js') + read('./passkeysController.js');
    const components = read('./ChangeLoginEmailTab.vue') +
      read('./ChangeLoginEmailCodeTab.vue') +
      read('../popups/PasskeyFeatureDetailsPopup.vue');
    expect(model).not.toMatch(/solid-js|from ['"]vue['"]|invokeApi/);
    expect(model).toContain('backend.account.sendVerifyEmailCode');
    expect(model).toContain('backend.account.verifyEmail');
    expect(model).toContain('backend.account.registerPasskey');
    expect(components).not.toContain('invokeApi');
  });
});
