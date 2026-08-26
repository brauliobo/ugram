import {describe, expect, it, vi} from 'vitest';
import AppSeamlessLoginManager from '@appManagers/appSeamlessLoginManager';

describe('AppSeamlessLoginManager URL authorization lifecycle', () => {
  it('declines a cancelled URL authorization through the manager', async() => {
    const invokeApi = vi.fn().mockResolvedValue(true);
    const manager = new AppSeamlessLoginManager();
    manager.apiManager = {invokeApi};

    await manager.declineUrlAuth('https://example.test/login');

    expect(invokeApi).toHaveBeenCalledWith('messages.declineUrlAuth', {
      url: 'https://example.test/login'
    });
  });

  it('checks match codes before accepting an authorization request', async() => {
    const invokeApi = vi.fn().mockResolvedValue(true);
    const manager = new AppSeamlessLoginManager();
    manager.apiManager = {invokeApi};

    await manager.checkUrlAuthMatchCode('https://example.test/login', '123-456');

    expect(invokeApi).toHaveBeenCalledWith('messages.checkUrlAuthMatchCode', {
      url: 'https://example.test/login',
      match_code: '123-456'
    });
  });
});
