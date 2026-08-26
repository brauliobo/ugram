var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it, vi } from 'vitest';
import App from '@config/app';
import AppAccountManager from '@appManagers/appAccountManager';
describe('AppAccountManager auth entry methods', () => {
    it('owns the auth.sendCode request and stores immediate authorization', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn().mockResolvedValue({
            _: 'auth.sentCodeSuccess',
            authorization: {
                _: 'auth.authorization',
                user: { id: 42 }
            }
        });
        const setUser = vi.fn().mockResolvedValue(undefined);
        const manager = new AppAccountManager();
        Object.assign(manager, { apiManager: { invokeApi, setUser } });
        yield manager.sendSignInCode('+15551234567');
        expect(invokeApi).toHaveBeenCalledWith('auth.sendCode', {
            phone_number: '+15551234567',
            api_id: App.id,
            api_hash: App.hash,
            settings: {
                _: 'codeSettings',
                pFlags: {}
            }
        });
        expect(setUser).toHaveBeenCalledWith({ id: 42 });
    }));
    it('owns auth.signIn and stores the resulting authorization', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn().mockResolvedValue({
            _: 'auth.authorization',
            user: { id: 43 }
        });
        const setUser = vi.fn().mockResolvedValue(undefined);
        const manager = new AppAccountManager();
        Object.assign(manager, { apiManager: { invokeApi, setUser } });
        const params = {
            phone_number: '+15551234567',
            phone_code_hash: 'hash',
            phone_code: '123456'
        };
        yield manager.signIn(params);
        expect(invokeApi).toHaveBeenCalledWith('auth.signIn', params, { ignoreErrors: true });
        expect(setUser).toHaveBeenCalledWith({ id: 43 });
    }));
    it('owns auth.resetLoginEmail for the code card resend action', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn().mockResolvedValue({ _: 'auth.sentCode' });
        const manager = new AppAccountManager();
        Object.assign(manager, { apiManager: { invokeApi } });
        yield manager.resetLoginEmail('+15551234567', 'hash');
        expect(invokeApi).toHaveBeenCalledWith('auth.resetLoginEmail', {
            phone_number: '+15551234567',
            phone_code_hash: 'hash'
        });
    }));
    it('owns auth.resendCode and preserves the next delivery state', () => __awaiter(void 0, void 0, void 0, function* () {
        const sentCode = {
            _: 'auth.sentCode',
            type: { _: 'auth.sentCodeTypeCall', length: 6 },
            phone_code_hash: 'next-hash',
            next_type: { _: 'auth.codeTypeSms' },
            timeout: 60
        };
        const invokeApi = vi.fn().mockResolvedValue(sentCode);
        const manager = new AppAccountManager();
        Object.assign(manager, { apiManager: { invokeApi } });
        const result = yield manager.resendSignInCode('+15551234567', 'hash');
        expect(invokeApi).toHaveBeenCalledWith('auth.resendCode', {
            flags: 0,
            phone_number: '+15551234567',
            phone_code_hash: 'hash'
        }, { ignoreErrors: true, rawError: true });
        expect(result).toMatchObject({ phone_number: '+15551234567', timeout: 60 });
    }));
    it('passes resend failure reasons through the auth flags', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn().mockResolvedValue({ _: 'auth.sentCode' });
        const manager = new AppAccountManager();
        Object.assign(manager, { apiManager: { invokeApi } });
        yield manager.resendSignInCode('+15551234567', 'hash', 'FIREBASE_PUSH_TIMEOUT');
        expect(invokeApi).toHaveBeenCalledWith('auth.resendCode', {
            flags: 1,
            phone_number: '+15551234567',
            phone_code_hash: 'hash',
            reason: 'FIREBASE_PUSH_TIMEOUT'
        }, { ignoreErrors: true, rawError: true });
    }));
    it('owns auth.cancelCode and auth.reportMissingCode cleanup calls', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn().mockResolvedValue({ _: 'boolTrue' });
        const manager = new AppAccountManager();
        Object.assign(manager, { apiManager: { invokeApi } });
        yield manager.cancelSignInCode('+15551234567', 'hash');
        yield manager.reportMissingSignInCode('+15551234567', 'hash');
        expect(invokeApi).toHaveBeenNthCalledWith(1, 'auth.cancelCode', {
            phone_number: '+15551234567',
            phone_code_hash: 'hash'
        }, { ignoreErrors: true, rawError: true });
        expect(invokeApi).toHaveBeenNthCalledWith(2, 'auth.reportMissingCode', {
            phone_number: '+15551234567',
            phone_code_hash: 'hash',
            mnc: 'none'
        }, { ignoreErrors: true, rawError: true });
    }));
    it('owns auth.signUp and stores the new authorization', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn().mockResolvedValue({
            _: 'auth.authorization',
            user: { id: 44 }
        });
        const setUser = vi.fn().mockResolvedValue(undefined);
        const manager = new AppAccountManager();
        Object.assign(manager, { apiManager: { invokeApi, setUser } });
        const params = {
            phone_number: '+15551234567',
            phone_code_hash: 'hash',
            first_name: 'Ada',
            last_name: 'Lovelace'
        };
        yield manager.signUp(params);
        expect(invokeApi).toHaveBeenCalledWith('auth.signUp', params);
        expect(setUser).toHaveBeenCalledWith({ id: 44 });
    }));
    it('owns QR login token export and migration import', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn()
            .mockResolvedValueOnce({
            _: 'auth.loginToken',
            token: new Uint8Array([1, 2, 3]),
            expires: 123
        })
            .mockResolvedValueOnce({
            _: 'auth.loginTokenSuccess',
            authorization: { _: 'auth.authorization', user: { id: 45 } }
        });
        const setBaseDcId = vi.fn().mockResolvedValue(undefined);
        const setUser = vi.fn().mockResolvedValue(undefined);
        const manager = new AppAccountManager();
        Object.assign(manager, { apiManager: { invokeApi, setBaseDcId, setUser } });
        yield manager.exportLoginToken([1, 2]);
        yield manager.importLoginToken(new Uint8Array([4, 5]), 3);
        expect(invokeApi).toHaveBeenNthCalledWith(1, 'auth.exportLoginToken', {
            api_id: App.id,
            api_hash: App.hash,
            except_ids: [1, 2]
        }, { ignoreErrors: true });
        expect(setBaseDcId).toHaveBeenCalledWith(3);
        expect(invokeApi).toHaveBeenNthCalledWith(2, 'auth.importLoginToken', {
            token: new Uint8Array([4, 5])
        }, { dcId: 3, ignoreErrors: true });
        expect(setUser).toHaveBeenCalledWith({ id: 45 });
    }));
    it('owns web-token authorization import and stores the user', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn().mockResolvedValue({
            _: 'auth.authorization',
            user: { id: 46 }
        });
        const setBaseDcId = vi.fn().mockResolvedValue(undefined);
        const setUser = vi.fn().mockResolvedValue(undefined);
        const manager = new AppAccountManager();
        Object.assign(manager, { apiManager: { invokeApi, setBaseDcId, setUser } });
        yield manager.importWebTokenAuthorization({ dcId: 4, token: 'web-token' });
        expect(setBaseDcId).toHaveBeenCalledWith(4);
        expect(invokeApi).toHaveBeenCalledWith('auth.importWebTokenAuthorization', {
            api_id: App.id,
            api_hash: App.hash,
            web_auth_token: 'web-token'
        }, { dcId: 4, ignoreErrors: true });
        expect(setUser).toHaveBeenCalledWith({ id: 46 });
    }));
});
