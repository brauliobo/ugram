import {describe, expect, it} from 'vitest';

import {authStateToCardSpec, getAuthTestCardSpec, isLegacyAuthCard, isVueAuthCard} from '@/vue/auth/authState';

describe('Vue auth state mapping', () => {
  it('maps the persisted sign-in state to the Vue card', () => {
    expect(authStateToCardSpec({_: 'authStateSignIn'})).toEqual({name: 'signIn'});
  });

  it('routes code and password through Vue while keeping the remaining cards legacy', () => {
    const authCode = authStateToCardSpec({
      _: 'authStateAuthCode',
      sentCode: {_: 'auth.sentCode'} as any
    });
    const password = authStateToCardSpec({_: 'authStatePassword'});
    const signQr = authStateToCardSpec({_: 'authStateSignQr'});

    expect(isLegacyAuthCard(authCode)).toBe(false);
    expect(isVueAuthCard(authCode)).toBe(true);
    expect(isVueAuthCard(password)).toBe(true);
    expect(isLegacyAuthCard(signQr)).toBe(true);
    expect(isLegacyAuthCard({name: 'signIn'})).toBe(false);
  });

  it('does not replace the normal auth entry point outside test mode', () => {
    expect(getAuthTestCardSpec({name: 'signIn'})).toEqual({name: 'signIn'});
  });
});
