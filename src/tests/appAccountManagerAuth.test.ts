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
});
