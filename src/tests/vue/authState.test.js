import { describe, expect, it } from 'vitest';
import { authStateToCardSpec, getAuthTestCardSpec, isLegacyAuthCard, isVueAuthCard } from '@/vue/auth/authState';
describe('Vue auth state mapping', () => {
    it('maps the persisted sign-in state to the Vue card', () => {
        expect(authStateToCardSpec({ _: 'authStateSignIn' })).toEqual({ name: 'signIn' });
    });
    it('routes every auth card through the Vue host', () => {
        const authCode = authStateToCardSpec({
            _: 'authStateAuthCode',
            sentCode: { _: 'auth.sentCode' }
        });
        const password = authStateToCardSpec({ _: 'authStatePassword' });
        const signQr = authStateToCardSpec({ _: 'authStateSignQr' });
        const signUp = authStateToCardSpec({
            _: 'authStateSignUp',
            authCode: { phone_number: '+15550000000', phone_code_hash: 'hash' }
        });
        const signImport = authStateToCardSpec({
            _: 'authStateSignImport',
            data: { token: 'token', userId: 1, dcId: 2, isTest: true, tgAddr: '' }
        });
        expect(isLegacyAuthCard(authCode)).toBe(false);
        expect(isVueAuthCard(authCode)).toBe(true);
        expect(isVueAuthCard(password)).toBe(true);
        expect(isLegacyAuthCard(signQr)).toBe(false);
        expect(isVueAuthCard(signQr)).toBe(true);
        expect(isVueAuthCard(signUp)).toBe(true);
        expect(isVueAuthCard(signImport)).toBe(true);
        expect(isLegacyAuthCard({ name: 'signIn' })).toBe(false);
    });
    it('does not replace the normal auth entry point outside test mode', () => {
        expect(getAuthTestCardSpec({ name: 'signIn' })).toEqual({ name: 'signIn' });
    });
});
