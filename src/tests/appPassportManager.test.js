import {describe, expect, it, vi} from 'vitest';
import AppPassportManager from '@appManagers/appPassportManager';

function createManager(options = {}) {
    const manager = new AppPassportManager;
    Object.assign(manager, {
        apiManager: {
            invokeApi: options.invokeApi || vi.fn().mockResolvedValue(true),
            invokeApiSingle: options.invokeApiSingle || vi.fn().mockResolvedValue(undefined),
            invokeApiSingleProcess: options.invokeApiSingleProcess || vi.fn()
        },
        appUsersManager: options.appUsersManager || {
            getUserInput: vi.fn((userId) => ({_: 'inputUser', user_id: userId})),
            saveApiUsers: vi.fn()
        }
    });
    return manager;
}

describe('AppPassportManager transport contracts', () => {
    it('caches passport configuration and resolves a not-modified response', async() => {
        const config = {
            _: 'help.passportConfig',
            hash: 42,
            countries_langs: {_: 'dataJSON', data: '{}'}
        };
        const invokeApiSingle = vi.fn()
            .mockResolvedValueOnce(config)
            .mockResolvedValueOnce({_: 'help.passportConfigNotModified'});
        const manager = createManager({invokeApiSingle});

        await expect(manager.getPassportConfig()).resolves.toBe(config);
        await expect(manager.getPassportConfig()).resolves.toBe(config);

        expect(invokeApiSingle).toHaveBeenNthCalledWith(1, 'help.getPassportConfig', {hash: 0});
        expect(invokeApiSingle).toHaveBeenNthCalledWith(2, 'help.getPassportConfig', {hash: 42});
    });

    it('requests authorization forms and stores the returned bot users', async() => {
        const users = [{_: 'user', id: 17}];
        const form = {
            _: 'account.authorizationForm',
            required_types: [],
            values: [],
            errors: [],
            users
        };
        const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult(form)));
        const saveApiUsers = vi.fn();
        const manager = createManager({
            invokeApiSingleProcess,
            appUsersManager: {saveApiUsers, getUserInput: vi.fn()}
        });

        await expect(manager.getAuthorizationForm(17, 'identity', 'public-key')).resolves.toBe(form);

        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'account.getAuthorizationForm',
            params: {
                bot_id: 17,
                scope: 'identity',
                public_key: 'public-key'
            },
            processResult: expect.any(Function)
        }));
        expect(saveApiUsers).toHaveBeenCalledWith(users);
    });

    it('routes secure-value CRUD and recipient errors through the manager', async() => {
        const invokeApiSingle = vi.fn().mockResolvedValue(true);
        const getUserInput = vi.fn(() => ({_: 'inputUser', user_id: 17}));
        const manager = createManager({
            invokeApiSingle,
            appUsersManager: {getUserInput, saveApiUsers: vi.fn()}
        });
        const types = [{_: 'secureValueTypeEmail'}];
        const value = {_: 'inputSecureValue', flags: 0, type: types[0]};
        const errors = [{_: 'secureValueError', type: types[0], hash: new Uint8Array([1]), text: 'invalid'}];

        await manager.getAllSecureValues();
        await manager.getSecureValue(types);
        await manager.saveSecureValue(value, 99);
        await manager.deleteSecureValue(types);
        await manager.setSecureValueErrors(17, errors);

        expect(invokeApiSingle).toHaveBeenNthCalledWith(1, 'account.getAllSecureValues');
        expect(invokeApiSingle).toHaveBeenNthCalledWith(2, 'account.getSecureValue', {types});
        expect(invokeApiSingle).toHaveBeenNthCalledWith(3, 'account.saveSecureValue', {
            value,
            secure_secret_id: 99
        });
        expect(invokeApiSingle).toHaveBeenNthCalledWith(4, 'account.deleteSecureValue', {types});
        expect(invokeApiSingle).toHaveBeenNthCalledWith(5, 'users.setSecureValueErrors', {
            id: {_: 'inputUser', user_id: 17},
            errors
        });
        expect(getUserInput).toHaveBeenCalledWith(17);
    });

    it('passes already encrypted authorization credentials to the account boundary', async() => {
        const invokeApi = vi.fn().mockResolvedValue(true);
        const manager = createManager({invokeApi});
        const valueHashes = [{_: 'secureValueHash', type: {_: 'secureValueTypePhone'}, hash: new Uint8Array([1])}];
        const credentials = {
            _: 'secureCredentialsEncrypted',
            data: new Uint8Array([2]),
            hash: new Uint8Array([3]),
            secret: new Uint8Array([4])
        };

        await manager.acceptAuthorization({
            botId: 17,
            scope: 'identity',
            publicKey: 'public-key',
            valueHashes,
            credentials
        });

        expect(invokeApi).toHaveBeenCalledWith('account.acceptAuthorization', {
            bot_id: 17,
            scope: 'identity',
            public_key: 'public-key',
            value_hashes: valueHashes,
            credentials
        });
    });
});
