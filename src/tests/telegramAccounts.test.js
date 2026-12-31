import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {reloadMock} = vi.hoisted(() => ({
  reloadMock: vi.fn()
}));

import {registerNavigationPort} from '@lib/uiHostPort';
import {changeAccount} from '@lib/accounts/changeAccount';
import {resetPlatformAdapter} from '@/ugram/platform';
import multimodalController from '@/ugram/multimodal/controller';
import {parseTelegramAccountNumber, setTelegramAccountsServices} from '@/ugram/multimodal/telegramAccounts';

describe('native zero-reload Telegram account switching', () => {
  let prevElectronHelpers;
  let unregisterNav;

  beforeEach(() => {
    reloadMock.mockReset();
    unregisterNav = registerNavigationPort({
      reload: reloadMock,
      navigateToUrl: vi.fn()
    });
    resetPlatformAdapter();
    prevElectronHelpers = window.electronHelpers;
    delete window.electronHelpers;
    multimodalController.resetForTests();
    setTelegramAccountsServices(null);
  });

  afterEach(() => {
    unregisterNav?.();
    unregisterNav = undefined;
    resetPlatformAdapter();
    if(prevElectronHelpers === undefined) {
      delete window.electronHelpers;
    } else {
      window.electronHelpers = prevElectronHelpers;
    }
    multimodalController.resetForTests();
    setTelegramAccountsServices(null);
    vi.restoreAllMocks();
  });

  it('parses Telegram account identifiers cleanly (number, numeric string, tg-N, default)', () => {
    expect(parseTelegramAccountNumber(1)).toBe(1);
    expect(parseTelegramAccountNumber('2')).toBe(2);
    expect(parseTelegramAccountNumber('tg-3')).toBe(3);
    expect(parseTelegramAccountNumber('default')).toBe(1);
    expect(() => parseTelegramAccountNumber(0)).toThrow(/Invalid Telegram account number/);
    expect(() => parseTelegramAccountNumber(5)).toThrow(/Invalid Telegram account number/);
    expect(() => parseTelegramAccountNumber('acc-2')).toThrow(/Invalid Telegram account number/);
  });

  it('routes changeAccount(2) through multimodal.switchTelegramAccount on Electron without calling reload', async() => {
    const switchTelegramAccount = vi.fn(async(accountNumber) => ({
      activeMode: 'telegram',
      views: {telegram: {activeAccountId: String(accountNumber), activeAccountNumber: accountNumber}}
    }));
    const openExternal = vi.fn();
    window.electronHelpers = {
      openExternal,
      multimodal: {
        getState: vi.fn(async() => ({activeMode: 'telegram'})),
        switchMode: vi.fn(async() => ({activeMode: 'telegram'})),
        switchTelegramAccount
      }
    };

    window.location.hash = '#/im?p=@durov';
    await changeAccount(2);

    expect(switchTelegramAccount).toHaveBeenCalledWith(2, {
      preserveHash: false,
      hash: ''
    });
    expect(reloadMock).not.toHaveBeenCalled();

    switchTelegramAccount.mockClear();
    await changeAccount(3, false, true);
    expect(switchTelegramAccount).toHaveBeenCalledWith(3, {
      preserveHash: true,
      hash: '#/im?p=@durov'
    });
    expect(reloadMock).not.toHaveBeenCalled();

    // newTab=true still opens external URL instead of switching in-place
    switchTelegramAccount.mockClear();
    changeAccount(2, true);
    expect(switchTelegramAccount).not.toHaveBeenCalled();
    expect(openExternal).toHaveBeenCalledWith(expect.stringContaining('account=2'));
  });

  it('falls back to appNavigationController.reload on Web when multimodal.switchTelegramAccount is absent', () => {
    changeAccount(2);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    const targetUrl = reloadMock.mock.calls[0][0];
    expect(targetUrl).toBeInstanceOf(URL);
    expect(targetUrl.searchParams.get('account')).toBe('2');

    reloadMock.mockClear();
    changeAccount(1);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(reloadMock.mock.calls[0][0].searchParams.has('account')).toBe(false);
  });

  it('invokes mmApi.switchTelegramAccount directly in multimodalController.switchAccount without BroadcastChannel round-trip', async() => {
    const switchTelegramAccount = vi.fn(async(accountNumber) => ({
      activeMode: 'telegram',
      isolatedShell: true,
      views: {
        telegram: {
          activeAccountId: String(accountNumber),
          activeAccountNumber: accountNumber
        }
      }
    }));
    window.electronHelpers = {
      multimodal: {
        getState: vi.fn(async() => ({
          activeMode: 'telegram',
          isolatedShell: true,
          views: {
            telegram: {activeAccountId: '1', activeAccountNumber: 1}
          }
        })),
        switchMode: vi.fn(async(mode) => ({activeMode: mode})),
        switchTelegramAccount,
        onStateChange: vi.fn(() => vi.fn())
      }
    };

    await multimodalController.init({shellHost: true});
    const res = await multimodalController.switchAccount('telegram', 'tg-2');

    expect(switchTelegramAccount).toHaveBeenCalledWith(2);
    expect(reloadMock).not.toHaveBeenCalled();
    expect(res).toMatchObject({
      id: '2',
      accountNumber: 2,
      active: true,
      switched: true
    });
    expect(multimodalController.getState().views.telegram.activeAccountId).toBe('2');
  });
});
