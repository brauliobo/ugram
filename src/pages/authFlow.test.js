import { describe, expect, it, vi } from 'vitest';
import { getCurrentAuthCard, navigateAuth, subscribeAuthNavigation } from '@/pages/authFlow';
describe('auth navigation model', () => {
    it('publishes the latest card and removes listeners cleanly', () => {
        const listener = vi.fn();
        const unsubscribe = subscribeAuthNavigation(listener);
        const authCode = {
            name: 'authCode',
            payload: {
                _: 'auth.sentCode',
                type: { _: 'auth.sentCodeTypeSms', length: 6 },
                phone_code_hash: 'test-hash',
                phone_number: '+15550000000'
            }
        };
        navigateAuth(authCode);
        expect(getCurrentAuthCard()).toEqual(authCode);
        expect(listener).toHaveBeenCalledOnce();
        expect(listener).toHaveBeenCalledWith(authCode);
        unsubscribe();
        navigateAuth({ name: 'signIn' });
        expect(getCurrentAuthCard()).toEqual({ name: 'signIn' });
        expect(listener).toHaveBeenCalledOnce();
    });
    it('supports independent subscribers for imperative callers', () => {
        const first = vi.fn();
        const second = vi.fn();
        const unsubscribeFirst = subscribeAuthNavigation(first);
        const unsubscribeSecond = subscribeAuthNavigation(second);
        navigateAuth({ name: 'signQR' });
        unsubscribeFirst();
        navigateAuth({ name: 'password' });
        unsubscribeSecond();
        expect(first).toHaveBeenCalledWith({ name: 'signQR' });
        expect(first).toHaveBeenCalledOnce();
        expect(second).toHaveBeenNthCalledWith(1, { name: 'signQR' });
        expect(second).toHaveBeenNthCalledWith(2, { name: 'password' });
    });
});
