import {describe, expect, it, vi} from 'vitest';
import AppAccountManager from '@appManagers/appAccountManager';

function createManager(options = {}) {
  const manager = new AppAccountManager();
  Object.assign(manager, {
    apiManager: {
      invokeApi: options.invokeApi || vi.fn().mockResolvedValue(true),
      invokeApiSingle: options.invokeApiSingle || vi.fn().mockResolvedValue({_: 'accountDaysTTL', days: 30}),
      invokeApiHashable: options.invokeApiHashable || vi.fn(),
      setUser: options.setUser || vi.fn().mockResolvedValue(undefined)
    },
    apiFileManager: options.apiFileManager || {upload: vi.fn().mockResolvedValue({_: 'inputFile', id: 1})},
    appDocsManager: options.appDocsManager || {saveDoc: vi.fn()},
    appUsersManager: options.appUsersManager || {saveApiUser: vi.fn()},
    rootScope: {dispatchEvent: options.dispatchEvent || vi.fn()}
  });
  return manager;
}

describe('AppAccountManager account and security APIs', () => {
  it('owns account timeout and authorization TTL mutations', async() => {
    const invokeApi = vi.fn().mockResolvedValue(true);
    const invokeApiSingle = vi.fn().mockResolvedValue({_: 'accountDaysTTL', days: 90});
    const manager = createManager({invokeApi, invokeApiSingle});

    await expect(manager.getAccountTTL()).resolves.toEqual({_: 'accountDaysTTL', days: 90});
    await manager.setAccountTTL(90);
    await manager.setAuthorizationTTL(45);

    expect(invokeApiSingle).toHaveBeenCalledWith('account.getAccountTTL');
    expect(invokeApi).toHaveBeenNthCalledWith(1, 'account.setAccountTTL', {
      ttl: {_: 'accountDaysTTL', days: 90}
    });
    expect(invokeApi).toHaveBeenNthCalledWith(2, 'account.setAuthorizationTTL', {
      authorization_ttl_days: 45
    });
  });

  it('shares the auth code shape across phone verification and change flows', async() => {
    const sentCode = {_: 'auth.sentCode', phone_code_hash: 'hash'};
    const invokeApi = vi.fn().mockResolvedValue(sentCode);
    const manager = createManager({invokeApi});

    await manager.sendVerifyPhoneCode('+15551234567');
    await manager.verifyPhone('+15551234567', 'hash', '123456');
    await manager.sendChangePhoneCode('+15557654321');
    const user = {_: 'user', id: 42};
    invokeApi.mockResolvedValueOnce(user);
    await expect(manager.changePhone('+15557654321', 'change-hash', '654321')).resolves.toBe(user);

    expect(invokeApi).toHaveBeenNthCalledWith(1, 'account.sendVerifyPhoneCode', {
      phone_number: '+15551234567',
      settings: {_: 'codeSettings', pFlags: {}}
    });
    expect(invokeApi).toHaveBeenNthCalledWith(2, 'account.verifyPhone', {
      phone_number: '+15551234567',
      phone_code_hash: 'hash',
      phone_code: '123456'
    });
    expect(invokeApi).toHaveBeenNthCalledWith(3, 'account.sendChangePhoneCode', {
      phone_number: '+15557654321',
      settings: {_: 'codeSettings', pFlags: {}}
    });
    expect(invokeApi).toHaveBeenNthCalledWith(4, 'account.changePhone', {
      phone_number: '+15557654321',
      phone_code_hash: 'change-hash',
      phone_code: '654321'
    });
    expect(manager.appUsersManager.saveApiUser).toHaveBeenCalledWith(user);
  });

  it('approves QR login tokens only through the account manager', async() => {
    const setUser = vi.fn().mockResolvedValue(undefined);
    const invokeApi = vi.fn().mockResolvedValue({
      _: 'auth.authorization',
      user: {_: 'user', id: 17}
    });
    const manager = createManager({invokeApi, setUser});
    const token = new Uint8Array([1, 2, 3]);

    await manager.acceptLoginToken(token);

    expect(invokeApi).toHaveBeenCalledWith('auth.acceptLoginToken', {token});
    expect(setUser).toHaveBeenCalledWith({_: 'user', id: 17});
  });

  it('owns confirmation-link and terms-of-service lifecycle calls', async() => {
    const invokeApi = vi.fn().mockResolvedValue(true);
    const invokeApiSingle = vi.fn().mockResolvedValue({_: 'help.termsOfServiceUpdateEmpty', expires: 10});
    const manager = createManager({invokeApi, invokeApiSingle});
    const settings = {_: 'codeSettings', pFlags: {allow_flashcall: true}};

    await manager.sendConfirmPhoneCode('reset-hash', settings);
    await manager.confirmPhone('phone-hash', '111111');
    await manager.getTermsOfServiceUpdate();
    await manager.acceptTermsOfService({_: 'dataJSON', data: '{}'});

    expect(invokeApi).toHaveBeenNthCalledWith(1, 'account.sendConfirmPhoneCode', {
      hash: 'reset-hash',
      settings
    });
    expect(invokeApi).toHaveBeenNthCalledWith(2, 'account.confirmPhone', {
      phone_code_hash: 'phone-hash',
      phone_code: '111111'
    });
    expect(invokeApiSingle).toHaveBeenCalledWith('help.getTermsOfServiceUpdate');
    expect(invokeApi).toHaveBeenNthCalledWith(3, 'help.acceptTermsOfService', {
      id: {_: 'dataJSON', data: '{}'}
    });
  });

  it('owns support identity and deep-link help lookups', async() => {
    const support = {_: 'help.support', user: {_: 'user', id: 23}};
    const supportName = {_: 'help.supportName', name: 'Support'};
    const deepLinkInfo = {_: 'help.deepLinkInfo', update_app: false};
    const invokeApiSingle = vi.fn()
      .mockResolvedValueOnce(support)
      .mockResolvedValueOnce(supportName)
      .mockResolvedValueOnce(deepLinkInfo);
    const manager = createManager({invokeApiSingle});

    await expect(manager.getSupport()).resolves.toBe(support);
    await expect(manager.getSupportName()).resolves.toBe(supportName);
    await expect(manager.getDeepLinkInfo('login')).resolves.toBe(deepLinkInfo);

    expect(invokeApiSingle).toHaveBeenNthCalledWith(1, 'help.getSupport');
    expect(invokeApiSingle).toHaveBeenNthCalledWith(2, 'help.getSupportName');
    expect(invokeApiSingle).toHaveBeenNthCalledWith(3, 'help.getDeepLinkInfo', {path: 'login'});
    expect(manager.appUsersManager.saveApiUser).toHaveBeenCalledWith(support.user);
  });

  it('owns recovery, Firebase delivery, code invalidation, and user-info help flows', async() => {
    const invokeApi = vi.fn().mockResolvedValue(true);
    const invokeApiSingle = vi.fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce({_: 'help.userInfo'});
    const getUserInput = vi.fn((userId) => ({_: 'inputUser', user_id: userId}));
    const manager = createManager({
      invokeApi,
      invokeApiSingle,
      appUsersManager: {getUserInput, saveApiUser: vi.fn()}
    });

    await manager.checkRecoveryPassword('recovery-code');
    await manager.requestFirebaseSms('+15551234567', 'phone-hash', {
      safetyNetToken: 'safety',
      playIntegrityToken: 'integrity',
      iosPushSecret: 'ios-secret'
    });
    await manager.invalidateSignInCodes(['stale-code']);
    await manager.getUserInfo(17);
    await manager.editUserInfo(17, 'about me', [{_: 'messageEntityBold', offset: 0, length: 5}]);
    await manager.getCdnConfig();

    await expect(manager.requestFirebaseSms('+15551234567', 'phone-hash')).rejects.toMatchObject({type: 'FIREBASE_TOKEN_REQUIRED'});
    expect(invokeApiSingle).toHaveBeenNthCalledWith(1, 'auth.checkRecoveryPassword', {code: 'recovery-code'});
    expect(invokeApiSingle).toHaveBeenNthCalledWith(2, 'account.invalidateSignInCodes', {codes: ['stale-code']});
    expect(invokeApiSingle).toHaveBeenNthCalledWith(3, 'help.getUserInfo', {
      user_id: {_: 'inputUser', user_id: 17}
    });
    expect(invokeApiSingle).toHaveBeenNthCalledWith(4, 'help.getCdnConfig');
    expect(invokeApi).toHaveBeenNthCalledWith(1, 'auth.requestFirebaseSms', {
      flags: 7,
      phone_number: '+15551234567',
      phone_code_hash: 'phone-hash',
      safety_net_token: 'safety',
      play_integrity_token: 'integrity',
      ios_push_secret: 'ios-secret'
    });
    expect(invokeApi).toHaveBeenNthCalledWith(2, 'help.editUserInfo', {
      user_id: {_: 'inputUser', user_id: 17},
      message: 'about me',
      entities: [{_: 'messageEntityBold', offset: 0, length: 5}]
    });
  });

  it('keeps saved ringtone documents in the document manager and invalidates after mutations', async() => {
    const document = {_: 'document', id: 7, access_hash: 8, file_reference: [], attributes: []};
    const saveDoc = vi.fn();
    const dispatchEvent = vi.fn();
    const invokeApiHashable = vi.fn(({processResult}) => Promise.resolve(processResult({
      _: 'account.savedRingtones',
      hash: 4,
      ringtones: [document]
    })));
    const invokeApi = vi.fn().mockResolvedValue({_: 'account.savedRingtone'});
    const manager = createManager({
      invokeApi,
      invokeApiHashable,
      appDocsManager: {saveDoc},
      dispatchEvent
    });

    await manager.getSavedRingtones();
    await manager.setRingtoneSaved(document, false);
    await manager.uploadRingtone({name: 'ding.ogg', type: 'audio/ogg'});

    expect(saveDoc).toHaveBeenCalledWith(document, {type: 'savedRingtones'});
    expect(invokeApi).toHaveBeenNthCalledWith(1, 'account.saveRingtone', {
      id: {_: 'inputDocument', id: 7, access_hash: 8, file_reference: []},
      unsave: true
    });
    expect(invokeApi).toHaveBeenNthCalledWith(2, 'account.uploadRingtone', {
      file: {_: 'inputFile', id: 1},
      file_name: 'ding.ogg',
      mime_type: 'audio/ogg'
    });
    expect(dispatchEvent).toHaveBeenCalledWith('saved_ringtones_update');
  });
});
