var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { afterEach, describe, expect, it, vi } from 'vitest';
import AppAccountManager, { applyUnconfirmedAuthorizationUpdate, filterExpiredUnconfirmedAuthorizations } from '@appManagers/appAccountManager';
const NOW = 1000000;
function makeUpdate(hash, unconfirmed, overrides = {}) {
    return Object.assign({ _: 'updateNewAuthorization', pFlags: unconfirmed ? { unconfirmed: true } : {}, hash, date: NOW, device: 'Safari on iPhone', location: 'Dubai, UAE' }, overrides);
}
function makeAuthorization(hash, unconfirmed, date = NOW) {
    return {
        _: 'authorization',
        pFlags: unconfirmed ? { unconfirmed: true } : {},
        hash,
        device_model: 'MacBook Pro',
        platform: 'macOS',
        system_version: '15.0',
        api_id: 1,
        app_name: 'Telegram Web',
        app_version: '1.0',
        date_created: date,
        date_active: date,
        ip: '127.0.0.1',
        country: 'UAE',
        region: 'Dubai'
    };
}
function makeManager() {
    return __awaiter(this, arguments, void 0, function* (options = {}) {
        var _a, _b, _c, _d;
        vi.useFakeTimers();
        vi.setSystemTime(NOW * 1000);
        const manager = new AppAccountManager();
        const dispatchEvent = vi.fn();
        const pushToState = vi.fn();
        const invokeApi = (_a = options.invokeApi) !== null && _a !== void 0 ? _a : vi.fn();
        const rootListeners = {};
        let updateListeners;
        const state = {
            appConfig: {
                authorization_autoconfirm_period: (_b = options.period) !== null && _b !== void 0 ? _b : 100
            },
            unconfirmedAuthorizations: (_c = options.saved) !== null && _c !== void 0 ? _c : []
        };
        Object.assign(manager, {
            apiManager: { invokeApi },
            apiUpdatesManager: {
                addMultipleEventsListeners: (listeners) => updateListeners = listeners
            },
            appStateManager: {
                getState: () => Promise.resolve(state),
                pushToState
            },
            rootScope: {
                addEventListener: (name, listener) => rootListeners[name] = listener,
                dispatchEvent
            }
        });
        const initialized = manager.after();
        (_d = options.beforeStateLoaded) === null || _d === void 0 ? void 0 : _d.call(options, rootListeners, updateListeners);
        yield initialized;
        return { dispatchEvent, invokeApi, manager, pushToState, rootListeners, updateListeners };
    });
}
afterEach(() => {
    vi.useRealTimers();
});
describe('unconfirmed authorizations', () => {
    it('upserts an unconfirmed update and removes it when the flag is cleared', () => {
        const initial = applyUnconfirmedAuthorizationUpdate([], makeUpdate(1, true));
        const replaced = applyUnconfirmedAuthorizationUpdate(initial, makeUpdate('1', true, {
            device: 'Telegram Desktop'
        }));
        expect(replaced).toEqual([{
                hash: '1',
                date: NOW,
                device: 'Telegram Desktop',
                location: 'Dubai, UAE'
            }]);
        expect(applyUnconfirmedAuthorizationUpdate(replaced, makeUpdate(1, false))).toEqual([]);
    });
    it('filters cached entries after the server autoconfirm period', () => {
        const authorizations = [{
                hash: 1,
                date: NOW - 9,
                device: 'First',
                location: 'Dubai'
            }, {
                hash: 2,
                date: NOW - 10,
                device: 'Second',
                location: 'Berlin'
            }];
        expect(filterExpiredUnconfirmedAuthorizations(authorizations, 10, NOW)).toEqual([authorizations[0]]);
    });
    it('restores, persists and expires cached entries', () => __awaiter(void 0, void 0, void 0, function* () {
        const active = {
            hash: 1,
            date: NOW - 5,
            device: 'Safari',
            location: 'Dubai'
        };
        const expired = {
            hash: 2,
            date: NOW - 11,
            device: 'Chrome',
            location: 'Berlin'
        };
        const { dispatchEvent, manager, pushToState } = yield makeManager({
            saved: [active, expired],
            period: 10
        });
        expect(manager.getUnconfirmedAuthorizations()).toEqual([active]);
        expect(pushToState).toHaveBeenCalledWith('unconfirmedAuthorizations', [active]);
        yield vi.advanceTimersByTimeAsync(5000);
        expect(manager.getUnconfirmedAuthorizations()).toEqual([]);
        expect(dispatchEvent).toHaveBeenCalledWith('unconfirmed_authorizations_update', []);
    }));
    it('does not erase persisted entries when app config arrives before state', () => __awaiter(void 0, void 0, void 0, function* () {
        const saved = {
            hash: 1,
            date: NOW - 5,
            device: 'Safari',
            location: 'Dubai'
        };
        const { manager, pushToState } = yield makeManager({
            saved: [saved],
            period: 100,
            beforeStateLoaded: (rootListeners) => {
                rootListeners.app_config({ authorization_autoconfirm_period: 200 });
            }
        });
        expect(manager.getUnconfirmedAuthorizations()).toEqual([saved]);
        expect(pushToState).not.toHaveBeenCalled();
    }));
    it('applies updates received before persisted state finishes loading', () => __awaiter(void 0, void 0, void 0, function* () {
        const saved = {
            hash: 1,
            date: NOW - 5,
            device: 'Safari',
            location: 'Dubai'
        };
        const { manager } = yield makeManager({
            saved: [saved],
            beforeStateLoaded: (_rootListeners, updateListeners) => {
                updateListeners.updateNewAuthorization(makeUpdate(2, true));
            }
        });
        expect(manager.getUnconfirmedAuthorizations().map(({ hash }) => hash)).toEqual([2, 1]);
    }));
    it('refreshes unconfirmed sessions after user authentication', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn().mockResolvedValue({
            _: 'account.authorizations',
            authorization_ttl_days: 30,
            authorizations: [makeAuthorization(20, true)]
        });
        const { manager, rootListeners } = yield makeManager({ invokeApi });
        rootListeners.user_auth();
        yield Promise.resolve();
        yield Promise.resolve();
        expect(invokeApi).toHaveBeenCalledWith('account.getAuthorizations');
        expect(manager.getUnconfirmedAuthorizations().map(({ hash }) => hash)).toEqual([20]);
    }));
    it('persists updateNewAuthorization changes and broadcasts them', () => __awaiter(void 0, void 0, void 0, function* () {
        const { dispatchEvent, manager, pushToState, updateListeners } = yield makeManager();
        updateListeners.updateNewAuthorization(makeUpdate(10, true));
        expect(manager.getUnconfirmedAuthorizations()).toEqual([{
                hash: 10,
                date: NOW,
                device: 'Safari on iPhone',
                location: 'Dubai, UAE'
            }]);
        expect(pushToState).toHaveBeenLastCalledWith('unconfirmedAuthorizations', manager.getUnconfirmedAuthorizations());
        expect(dispatchEvent).toHaveBeenLastCalledWith('unconfirmed_authorizations_update', manager.getUnconfirmedAuthorizations());
        updateListeners.updateNewAuthorization(makeUpdate(10, false));
        expect(manager.getUnconfirmedAuthorizations()).toEqual([]);
    }));
    it('reconciles persisted reviews with account.getAuthorizations', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn().mockResolvedValue({
            _: 'account.authorizations',
            authorization_ttl_days: 30,
            authorizations: [
                makeAuthorization(10, false),
                makeAuthorization(20, true, NOW - 1)
            ]
        });
        const { manager } = yield makeManager({ invokeApi });
        yield manager.getAuthorizations();
        expect(manager.getUnconfirmedAuthorizations()).toEqual([{
                hash: 20,
                date: NOW - 1,
                device: 'MacBook Pro, macOS',
                location: 'Dubai, UAE'
            }]);
    }));
    it('deduplicates parallel authorizations requests', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveRequest;
        const response = new Promise((resolve) => resolveRequest = resolve);
        const invokeApi = vi.fn().mockReturnValue(response);
        const { manager } = yield makeManager({ invokeApi });
        const firstRequest = manager.getAuthorizations();
        const secondRequest = manager.getAuthorizations();
        expect(invokeApi).toHaveBeenCalledTimes(1);
        resolveRequest({
            _: 'account.authorizations',
            authorization_ttl_days: 30,
            authorizations: [makeAuthorization(20, true)]
        });
        yield Promise.all([firstRequest, secondRequest]);
        expect(manager.getUnconfirmedAuthorizations().map(({ hash }) => hash)).toEqual([20]);
    }));
    it('allows retrying authorizations after a failed request', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn()
            .mockRejectedValueOnce(new Error('network'))
            .mockResolvedValueOnce({
            _: 'account.authorizations',
            authorization_ttl_days: 30,
            authorizations: [makeAuthorization(20, true)]
        });
        const { manager } = yield makeManager({ invokeApi });
        yield expect(manager.getAuthorizations()).rejects.toThrow('network');
        yield manager.getAuthorizations();
        expect(invokeApi).toHaveBeenCalledTimes(2);
        expect(manager.getUnconfirmedAuthorizations().map(({ hash }) => hash)).toEqual([20]);
    }));
    it('replays a new authorization update over an in-flight sessions response', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveRequest;
        const response = new Promise((resolve) => resolveRequest = resolve);
        const invokeApi = vi.fn().mockReturnValue(response);
        const { manager, updateListeners } = yield makeManager({ invokeApi });
        const request = manager.getAuthorizations();
        updateListeners.updateNewAuthorization(makeUpdate(20, true));
        resolveRequest({
            _: 'account.authorizations',
            authorization_ttl_days: 30,
            authorizations: [makeAuthorization(10, true, NOW - 1)]
        });
        yield request;
        expect(manager.getUnconfirmedAuthorizations().map(({ hash }) => hash)).toEqual([20, 10]);
    }));
    it('replays a confirmation update over an in-flight sessions response', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveRequest;
        const response = new Promise((resolve) => resolveRequest = resolve);
        const invokeApi = vi.fn().mockReturnValue(response);
        const { manager, updateListeners } = yield makeManager({ invokeApi });
        const request = manager.getAuthorizations();
        updateListeners.updateNewAuthorization(makeUpdate(10, false));
        resolveRequest({
            _: 'account.authorizations',
            authorization_ttl_days: 30,
            authorizations: [makeAuthorization(10, true)]
        });
        yield request;
        expect(manager.getUnconfirmedAuthorizations()).toEqual([]);
    }));
    it('keeps a bulk sessions reset over an in-flight sessions response', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveRequest;
        const response = new Promise((resolve) => resolveRequest = resolve);
        const invokeApi = vi.fn((method) => {
            return method === 'account.getAuthorizations' ? response : Promise.resolve(true);
        });
        const { manager } = yield makeManager({ invokeApi });
        const request = manager.getAuthorizations();
        yield manager.resetAuthorizations();
        resolveRequest({
            _: 'account.authorizations',
            authorization_ttl_days: 30,
            authorizations: [makeAuthorization(10, true)]
        });
        yield request;
        expect(invokeApi).toHaveBeenCalledWith('auth.resetAuthorizations');
        expect(manager.getUnconfirmedAuthorizations()).toEqual([]);
    }));
    it('confirms or resets through the account manager before removing the review', () => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApi = vi.fn().mockResolvedValue(true);
        const { manager, updateListeners } = yield makeManager({ invokeApi });
        updateListeners.updateNewAuthorization(makeUpdate(10, true));
        updateListeners.updateNewAuthorization(makeUpdate(20, true));
        yield manager.confirmUnconfirmedAuthorization(20);
        expect(invokeApi).toHaveBeenCalledWith('account.changeAuthorizationSettings', {
            hash: 20,
            call_requests_disabled: undefined,
            encrypted_requests_disabled: undefined,
            confirmed: true
        });
        expect(manager.getUnconfirmedAuthorizations().map(({ hash }) => hash)).toEqual([10]);
        yield manager.resetAuthorization(10);
        expect(invokeApi).toHaveBeenCalledWith('account.resetAuthorization', { hash: 10 });
        expect(manager.getUnconfirmedAuthorizations()).toEqual([]);
    }));
});
