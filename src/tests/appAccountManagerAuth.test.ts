import {describe, expect, it, vi} from 'vitest';

import App from '@config/app';
import AppAccountManager from '@appManagers/appAccountManager';

describe('AppAccountManager auth entry methods', () => {
  it('owns the auth.sendCode request and stores immediate authorization', async() => {
    const invokeApi = vi.fn().mockResolvedValue({
      _: 'auth.sentCodeSuccess',
      authorization: {
        _: 'auth.authorization',
        user: {id: 42}
      }
    });
    const setUser = vi.fn().mockResolvedValue(undefined);
    const manager = new AppAccountManager();
    Object.assign(manager as any, {apiManager: {invokeApi, setUser}});

    await manager.sendSignInCode('+15551234567');

    expect(invokeApi).toHaveBeenCalledWith('auth.sendCode', {
      phone_number: '+15551234567',
      api_id: App.id,
      api_hash: App.hash,
      settings: {
        _: 'codeSettings',
        pFlags: {}
      }
    });
    expect(setUser).toHaveBeenCalledWith({id: 42});
  });

  it('owns auth.signIn and stores the resulting authorization', async() => {
    const invokeApi = vi.fn().mockResolvedValue({
      _: 'auth.authorization',
      user: {id: 43}
    });
    const setUser = vi.fn().mockResolvedValue(undefined);
    const manager = new AppAccountManager();
    Object.assign(manager as any, {apiManager: {invokeApi, setUser}});
    const params = {
      phone_number: '+15551234567',
      phone_code_hash: 'hash',
      phone_code: '123456'
    };

    await manager.signIn(params);

    expect(invokeApi).toHaveBeenCalledWith('auth.signIn', params, {ignoreErrors: true});
    expect(setUser).toHaveBeenCalledWith({id: 43});
  });

  it('owns auth.resetLoginEmail for the code card resend action', async() => {
    const invokeApi = vi.fn().mockResolvedValue({_: 'auth.sentCode'});
    const manager = new AppAccountManager();
    Object.assign(manager as any, {apiManager: {invokeApi}});

    await manager.resetLoginEmail('+15551234567', 'hash');

    expect(invokeApi).toHaveBeenCalledWith('auth.resetLoginEmail', {
      phone_number: '+15551234567',
      phone_code_hash: 'hash'
    });
  });

  it('owns auth.signUp and stores the new authorization', async() => {
    const invokeApi = vi.fn().mockResolvedValue({
      _: 'auth.authorization',
      user: {id: 44}
    });
    const setUser = vi.fn().mockResolvedValue(undefined);
    const manager = new AppAccountManager();
    Object.assign(manager as any, {apiManager: {invokeApi, setUser}});
    const params = {
      phone_number: '+15551234567',
      phone_code_hash: 'hash',
      first_name: 'Ada',
      last_name: 'Lovelace'
    };

    await manager.signUp(params);

    expect(invokeApi).toHaveBeenCalledWith('auth.signUp', params);
    expect(setUser).toHaveBeenCalledWith({id: 44});
  });

  it('owns QR login token export and migration import', async() => {
    const invokeApi = vi.fn()
    .mockResolvedValueOnce({
      _: 'auth.loginToken',
      token: new Uint8Array([1, 2, 3]),
      expires: 123
    })
    .mockResolvedValueOnce({
      _: 'auth.loginTokenSuccess',
      authorization: {_: 'auth.authorization', user: {id: 45}}
    });
    const setBaseDcId = vi.fn().mockResolvedValue(undefined);
    const setUser = vi.fn().mockResolvedValue(undefined);
    const manager = new AppAccountManager();
    Object.assign(manager as any, {apiManager: {invokeApi, setBaseDcId, setUser}});

    await manager.exportLoginToken([1, 2]);
    await manager.importLoginToken(new Uint8Array([4, 5]), 3);

    expect(invokeApi).toHaveBeenNthCalledWith(1, 'auth.exportLoginToken', {
      api_id: App.id,
      api_hash: App.hash,
      except_ids: [1, 2]
    }, {ignoreErrors: true});
    expect(setBaseDcId).toHaveBeenCalledWith(3);
    expect(invokeApi).toHaveBeenNthCalledWith(2, 'auth.importLoginToken', {
      token: new Uint8Array([4, 5])
    }, {dcId: 3, ignoreErrors: true});
    expect(setUser).toHaveBeenCalledWith({id: 45});
  });

  it('owns web-token authorization import and stores the user', async() => {
    const invokeApi = vi.fn().mockResolvedValue({
      _: 'auth.authorization',
      user: {id: 46}
    });
    const setBaseDcId = vi.fn().mockResolvedValue(undefined);
    const setUser = vi.fn().mockResolvedValue(undefined);
    const manager = new AppAccountManager();
    Object.assign(manager as any, {apiManager: {invokeApi, setBaseDcId, setUser}});

    await manager.importWebTokenAuthorization({dcId: 4, token: 'web-token'});

    expect(setBaseDcId).toHaveBeenCalledWith(4);
    expect(invokeApi).toHaveBeenCalledWith('auth.importWebTokenAuthorization', {
      api_id: App.id,
      api_hash: App.hash,
      web_auth_token: 'web-token'
    }, {dcId: 4, ignoreErrors: true});
    expect(setUser).toHaveBeenCalledWith({id: 46});
  });
});
