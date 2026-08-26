import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const authComponents = [
  '../../vue/auth/AuthFlowHost.vue',
  '../../vue/auth/AuthCodeCard.vue',
  '../../vue/auth/AuthCodeInput.vue',
  '../../vue/auth/AuthIllustration.vue',
  '../../vue/auth/AuthLanguageButton.vue',
  '../../vue/auth/AuthPasskeyButton.vue',
  '../../vue/auth/EmailRecoverCard.vue',
  '../../vue/auth/PasswordCard.vue',
  '../../vue/auth/SignImportCard.vue',
  '../../vue/auth/SignInCard.vue',
  '../../vue/auth/SignQRCard.vue',
  '../../vue/auth/SignUpCard.vue'
];

describe('direct Vue auth boundary', () => {
  it('owns every rendered auth control and illustration in Vue with Pug', () => {
    const source = authComponents.map(read).join('\n');

    expect(source).not.toMatch(/solid-js|CodeInputFieldCompat|PasswordInputField|TrackingMonkey|PasswordMonkey|new InputField/);
    expect(source).not.toContain('@components/popups/emailSetup');
    expect(source).not.toMatch(/apiManager\.invokeApi|managers\.apiManager/);
    expect(source.match(/<script setup vapor>/g)).toHaveLength(authComponents.length);
    expect(source.match(/<template lang="pug">/g)).toHaveLength(authComponents.length);
    expect(source).not.toMatch(/\b(?:createApp|createVaporApp|mountVue|vaporInteropPlugin|renderComponent)\b|\.jsx\b|__awaiter/);
    expect(read('../../vue/auth/AuthCodeInput.vue')).toContain('autocomplete="one-time-code"');
    expect(read('../../vue/auth/AuthCodeCard.vue')).toContain('data-testid="auth-resend-code"');
    expect(read('../../vue/auth/AuthCodeCard.vue')).toContain('cancelSignInCode');
    expect(read('../../vue/auth/PasswordCard.vue')).toContain('button.toggle-visible');
    expect(read('../../vue/auth/SignUpCard.vue')).toContain('input#auth-sign-up-first-name.input-field-input');
  });

  it('registers all owned cards directly in the production Vue host', () => {
    const host = read('../../vue/auth/AuthFlowHost.vue');
    const mount = read('../../pages/mountAuthFlow.js');
    for(const card of ['AuthCodeCard', 'EmailRecoverCard', 'SignUpCard', 'PasswordCard']) {
      expect(host).toContain(`import ${card} from '@/vue/auth/${card}.vue'`);
      expect(host).toContain(`${card}(v-`);
    }
    expect(mount).toContain("import AuthFlowHost from '@/vue/auth/AuthFlowHost.vue'");
    expect(mount).toContain('mountVueRegion({');
    expect(mount).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(mount).not.toMatch(/AuthCardsHost|pages\/cards|solid-js|\bmountVue\b|\bcreateApp\b|\bcreateVaporApp\b/);
  });

  it('has no remaining production or test owners for the removed Solid auth cards', () => {
    for(const card of ['AuthCodeCard.tsx', 'EmailRecoverCard.tsx', 'SignUpCard.tsx', 'PasswordCard.tsx']) {
      expect(existsSync(new URL(`../../pages/cards/${card}`, import.meta.url))).toBe(false);
    }
    expect(existsSync(new URL('../../components/monkeys/tracking.js', import.meta.url))).toBe(false);
  });

  it('keeps the authenticated handoff at its owning application layer', () => {
    const bootstrap = read('../../pages/bootstrapIm.js');

    expect(bootstrap).toContain("pushToState('authState', {_: 'authStateSignedIn'})");
    expect(bootstrap).toContain("import appDialogsManager from '@lib/appDialogsManager'");
    expect(bootstrap).toContain('dialogsManager.start()');
    expect(bootstrap).toContain('services.scheduleAuthDisposal(disposeActiveAuthFlow)');
    expect(bootstrap).not.toMatch(/__awaiter|solid-js|\bcreateApp\b|\bcreateVaporApp\b|\bmountVue\b/);
  });
});
