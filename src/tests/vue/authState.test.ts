import {describe, expect, it} from 'vitest';

import {authStateToCardSpec, isLegacyAuthCard} from '@/vue/auth/authState';

describe('Vue auth state mapping', () => {
  it('maps the persisted sign-in state to the Vue card', () => {
    expect(authStateToCardSpec({_: 'authStateSignIn'})).toEqual({name: 'signIn'});
  });

  it('keeps every unmigrated auth state on the legacy card host', () => {
    const authCode = authStateToCardSpec({
      _: 'authStateAuthCode',
      sentCode: {_: 'auth.sentCode'} as any
    });
    const signQr = authStateToCardSpec({_: 'authStateSignQr'});

    expect(isLegacyAuthCard(authCode)).toBe(true);
    expect(isLegacyAuthCard(signQr)).toBe(true);
    expect(isLegacyAuthCard({name: 'signIn'})).toBe(false);
  });
});
