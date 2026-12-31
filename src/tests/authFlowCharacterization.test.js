import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {registerProvider, resetProviders} from '@backend';
import {createTelegramProvider} from '@/backends/telegram';
import {setTelegramInvoker} from '@/backends/telegram/transport';
import {mountVueRegion} from '@/vue';
import I18n from '@lib/langPack';

const mocks = vi.hoisted(() => ({
  getCurrentAccount: vi.fn(() => 1),
  changeAccount: vi.fn(),
  getUserIds: vi.fn(async() => []),
  confirmationShow: vi.fn(async() => undefined),
  bootstrapIm: vi.fn(async() => undefined),
  toastNew: vi.fn(),
  sessionGet: vi.fn(async() => undefined),
  sessionSet: vi.fn(async() => undefined),
  sessionDelete: vi.fn(async() => undefined)
}));

vi.mock('@lib/accounts/getCurrentAccount', () => ({getCurrentAccount: mocks.getCurrentAccount}));
vi.mock('@lib/accounts/changeAccount', () => ({
  changeAccount: mocks.changeAccount,
  supportsNativeTelegramAccountSwitch: () => true
}));
vi.mock('@lib/accounts/accountController', () => ({
  default: {getUserIds: mocks.getUserIds}
}));
vi.mock('@components/popups/simpleConfirmation', () => ({
  SimpleConfirmationPopup: {show: mocks.confirmationShow}
}));
vi.mock('@components/toast', () => ({toastNew: mocks.toastNew}));
vi.mock('@/pages/bootstrapIm', () => ({bootstrapIm: mocks.bootstrapIm}));
vi.mock('@lib/sessionStorage', () => ({
  default: {
    get: mocks.sessionGet,
    set: mocks.sessionSet,
    delete: mocks.sessionDelete
  }
}));
vi.mock('@helpers/dom/loadFonts', () => ({default: async() => undefined}));
vi.mock('@environment/webAuthn', () => ({default: true}));
vi.mock('qr-code-styling', () => ({
  default: class FakeQRCodeStyling {
    append(el) {
      const canvas = document.createElement('canvas');
      el.append(canvas);
    }
  }
}));

const {default: AuthFlowHost} = await import('@/vue/auth/AuthFlowHost.vue');
const {default: AuthCodeCard} = await import('@/vue/auth/AuthCodeCard.vue');
const {default: PasswordCard} = await import('@/vue/auth/PasswordCard.vue');
const {default: EmailRecoverCard} = await import('@/vue/auth/EmailRecoverCard.vue');
const {default: SignQRCard} = await import('@/vue/auth/SignQRCard.vue');
const {default: AuthPasskeyButton} = await import('@/vue/auth/AuthPasskeyButton.vue');
const {default: SignImportCard} = await import('@/vue/auth/SignImportCard.vue');
const {default: SignUpCard} = await import('@/vue/auth/SignUpCard.vue');
const {authStateToCardSpec} = await import('@/vue/auth/authState');

async function flush(ms = 0) {
  await nextTick();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, ms));
  await nextTick();
}

function setupTelegramTransport(handlers) {
  const calls = [];
  setTelegramInvoker(({name, method, args}) => {
    calls.push({name, method, args});
    const key = `${name}.${method}`;
    if(handlers[key]) {
      return Promise.resolve(handlers[key](...args));
    }
    if(key === 'appStateManager.pushToState') {
      return Promise.resolve();
    }
    if(key === 'timeManager.getServerTimeOffset') {
      return Promise.resolve(0);
    }
    return Promise.resolve();
  });
  registerProvider(createTelegramProvider(), {activate: true});
  return calls;
}

describe('B-AUTH characterization: current Telegram login behaviour', () => {
  let host;
  let handle;
  const savedStrings = new Map();

  function setLangString(key, value) {
    if(!savedStrings.has(key)) {
      savedStrings.set(key, I18n.strings.get(key));
    }
    I18n.strings.set(key, {_: 'langPackString', key, value});
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentAccount.mockReturnValue(1);
    mocks.getUserIds.mockResolvedValue([]);
    mocks.confirmationShow.mockResolvedValue(undefined);
    host = document.createElement('div');
    document.body.append(host);
    setLangString('Login.Code.SentSms', 'Sent via SMS');
    setLangString('Login.Code.SentInApp', 'Sent in Telegram app');
    setLangString('Login.Code.SentCall', 'Sent via phone call');
    setLangString('Login.Code.SentEmail', 'Sent to %s');
    setLangString('PhoneNumber.Code.Fragment.Info', 'Open %s');
    setLangString('Login.Code.Resend', 'Resend %s');
    setLangString('Login.Code.NoCode', 'No code %s');
    setLangString('Login.Code.Reported', 'Missing code reported');
    setLangString('TroubleEmail', 'Trouble email %s');
    setLangString('ForgotPassword', 'Forgot? %s');
    setLangString('Login.ResetPassword.Subtitle', 'Code sent to %s');
  });

  afterEach(() => {
    handle?.unmount();
    handle = undefined;
    host?.remove();
    resetProviders();
    setTelegramInvoker(null);
    for(const [k, v] of savedStrings.entries()) {
      if(v === undefined) I18n.strings.delete(k);
      else I18n.strings.set(k, v);
    }
    savedStrings.clear();
  });

  it('renders phone code delivery types (sms, app, call, email, fragment external link)', async() => {
    setupTelegramTransport({});
    const cases = [
      [{_: 'auth.sentCodeTypeSms', length: 5}, 'Sent via SMS'],
      [{_: 'auth.sentCodeTypeApp', length: 5}, 'Sent in Telegram app'],
      [{_: 'auth.sentCodeTypeCall', length: 5}, 'Sent via phone call'],
      [{_: 'auth.sentCodeTypeEmailCode', length: 6, email_pattern: 'a***@b.co'}, '@b.co'],
      [{_: 'auth.sentCodeTypeFragmentSms', length: 6, url: 'https://fragment.com/code'}, 'https://fragment.com/code']
    ];

    for(const [type, expectedText] of cases) {
      const cardHost = document.createElement('div');
      document.body.append(cardHost);
      const h = mountVueRegion({
        component: AuthCodeCard,
        props: {
          spec: {
            name: 'authCode',
            payload: {
              _: 'auth.sentCode',
              type,
              phone_number: '+15550001111',
              phone_code_hash: 'hash-1',
              timeout: 0
            }
          },
          onNavigate: vi.fn(),
          onToIm: vi.fn()
        },
        target: cardHost
      });
      await flush();
      expect(cardHost.innerHTML).toContain(expectedText);
      h.unmount();
      cardHost.remove();
    }
  });

  it('handles resend, cancel/edit number, missing code report, and login email reset', async() => {
    const onNavigate = vi.fn();
    const calls = setupTelegramTransport({
      'appAccountManager.resendSignInCode': () => ({
        _: 'auth.sentCode',
        type: {_: 'auth.sentCodeTypeSms', length: 5},
        phone_number: '+15550001111',
        phone_code_hash: 'hash-2',
        timeout: 0
      }),
      'appAccountManager.reportMissingSignInCode': () => true,
      'appAccountManager.cancelSignInCode': () => true,
      'appAccountManager.resetLoginEmail': () => ({
        _: 'auth.sentCode',
        type: {_: 'auth.sentCodeTypeSms', length: 5},
        phone_code_hash: 'hash-reset',
        timeout: 0
      })
    });

    handle = mountVueRegion({
      component: AuthCodeCard,
      props: {
        spec: {
          name: 'authCode',
          payload: {
            _: 'auth.sentCode',
            type: {_: 'auth.sentCodeTypeEmailCode', length: 6, email_pattern: 'a***@b.co', reset_available_period: 60},
            next_type: {_: 'auth.sentCodeTypeSms'},
            phone_number: '+15550001111',
            phone_code_hash: 'hash-1',
            timeout: 0
          }
        },
        onNavigate,
        onToIm: vi.fn()
      },
      target: host
    });
    await flush();

    // Reset login email (while still on email code)
    const resetEmailLink = host.querySelector('[data-testid="auth-reset-email"] a');
    resetEmailLink?.click();
    await flush();
    expect(calls.some((c) => c.method === 'resetLoginEmail')).toBe(true);

    // Resend (after resetLoginEmail returned sms code without next_type, mount fresh card or test resend first)
    const resendHost = document.createElement('div');
    document.body.append(resendHost);
    const resendHandle = mountVueRegion({
      component: AuthCodeCard,
      props: {
        spec: {
          name: 'authCode',
          payload: {
            _: 'auth.sentCode',
            type: {_: 'auth.sentCodeTypeSms', length: 5},
            next_type: {_: 'auth.sentCodeTypeCall'},
            phone_number: '+15550001111',
            phone_code_hash: 'hash-1',
            timeout: 0
          }
        },
        onNavigate,
        onToIm: vi.fn()
      },
      target: resendHost
    });
    await flush();
    resendHost.querySelector('[data-testid="auth-resend-code"] a')?.click();
    await flush();
    expect(calls.some((c) => c.method === 'resendSignInCode')).toBe(true);

    // Report missing code (after resend cleared next_type)
    resendHost.querySelector('[data-testid="auth-resend-code"] a')?.click();
    await flush();
    expect(calls.some((c) => c.method === 'reportMissingSignInCode')).toBe(true);

    // Edit phone -> cancelSignInCode + navigate signIn
    resendHost.querySelector('[data-testid="auth-edit-phone"]').click();
    await flush();
    expect(calls.some((c) => c.method === 'cancelSignInCode')).toBe(true);
    expect(onNavigate).toHaveBeenCalledWith({name: 'signIn'});
    resendHandle.unmount();
    resendHost.remove();
  });

  it('handles 2FA stale SRP refresh, recovery by email, and account deletion fallback', async() => {
    let stateCount = 0;
    const onNavigate = vi.fn();
    const onToIm = vi.fn();
    const calls = setupTelegramTransport({
      'passwordManager.getState': () => ({
        _: 'account.password',
        hint: `hint-${++stateCount}`,
        pFlags: {has_password: true}
      }),
      'passwordManager.check': (pw) => {
        if(pw === 'wrong') return Promise.reject({type: 'PASSWORD_HASH_INVALID'});
        return {_: 'auth.authorization'};
      },
      'passwordManager.requestRecovery': () => Promise.reject({type: 'PASSWORD_RECOVERY_NA'}),
      'appAccountManager.deleteAccount': () => true,
      'passwordManager.confirmPasswordResetEmail': () => true
    });

    handle = mountVueRegion({
      component: PasswordCard,
      props: {spec: {}, onNavigate, onToIm},
      target: host
    });
    await flush();
    expect(stateCount).toBe(1);

    // Wrong password triggers SRP state refresh
    const input = host.querySelector('[data-testid="auth-password-input"]');
    input.value = 'wrong';
    input.dispatchEvent(new Event('input'));
    await nextTick();
    host.querySelector('form').dispatchEvent(new Event('submit', {cancelable: true}));
    await flush();
    expect(stateCount).toBe(2);

    // Forgot password with PASSWORD_RECOVERY_NA falls back to deleteAccount
    host.querySelector('[data-testid="auth-forgot-password"] a').click();
    await flush();
    expect(calls.some((c) => c.method === 'deleteAccount')).toBe(true);
    expect(onNavigate).toHaveBeenCalledWith({name: 'signIn'});

    // Email recovery card submits code -> toIm
    const recoverHost = document.createElement('div');
    document.body.append(recoverHost);
    const recoverHandle = mountVueRegion({
      component: EmailRecoverCard,
      props: {spec: {name: 'emailRecover', payload: {email_pattern: 'u***@b.co'}}, onNavigate, onToIm},
      target: recoverHost
    });
    await flush();
    const codeInput = recoverHost.querySelector('input');
    codeInput.value = '123456';
    codeInput.dispatchEvent(new Event('input'));
    await flush();
    expect(calls.some((c) => c.method === 'confirmPasswordResetEmail')).toBe(true);
    expect(onToIm).toHaveBeenCalledTimes(1);
    recoverHandle.unmount();
    recoverHost.remove();
  });

  it('handles QR DC migration and SESSION_PASSWORD_NEEDED transition', async() => {
    const onNavigate = vi.fn();
    const calls = setupTelegramTransport({
      'appAccountManager.exportLoginToken': () => ({
        _: 'auth.loginTokenMigrateTo',
        dc_id: 4,
        token: new Uint8Array([1, 2, 3])
      }),
      'appAccountManager.importLoginToken': () => Promise.reject({type: 'SESSION_PASSWORD_NEEDED'})
    });

    handle = mountVueRegion({
      component: SignQRCard,
      props: {onNavigate, onToIm: vi.fn()},
      target: host
    });
    await flush(30);
    expect(calls.some((c) => c.method === 'exportLoginToken')).toBe(true);
    expect(calls.some((c) => c.method === 'importLoginToken' && c.args[1] === 4)).toBe(true);
    expect(onNavigate).toHaveBeenCalledWith({name: 'password'});
  });

  it('handles passkey DC routing and duplicate account already logged in', async() => {
    const onToIm = vi.fn();
    const calls = setupTelegramTransport({
      'appAccountManager.getPasskeyLoginOptions': () => [2, {options: {data: JSON.stringify({publicKey: {}})}}],
      'appAccountManager.setPasskeyLoginBaseDcId': () => undefined,
      'appAccountManager.finishPasskeyLogin': () => ({_: 'auth.authorization'})
    });

    const origCreds = navigator.credentials;
    const origParse = globalThis.PublicKeyCredential;
    const makeCred = (dcId, userId) => ({
      toJSON: () => ({
        id: 'cred-1',
        rawId: 'cred-1',
        response: {
          clientDataJSON: btoa('{}'),
          authenticatorData: btoa('auth'),
          signature: btoa('sig'),
          userHandle: btoa(`${dcId}:${userId}`)
        }
      })
    });
    globalThis.PublicKeyCredential = {parseRequestOptionsFromJSON: (x) => x};

    try {
      // Case 1: duplicate account already logged in -> changeAccount(1), no finishPasskeyLogin
      mocks.getUserIds.mockResolvedValueOnce([777]);
      Object.defineProperty(navigator, 'credentials', {
        configurable: true,
        value: {get: vi.fn(async() => makeCred(4, 777))}
      });

      handle = mountVueRegion({
        component: AuthPasskeyButton,
        props: {onNavigate: vi.fn(), onToIm},
        target: host
      });
      await flush();
      host.querySelector('[data-testid="auth-passkey-button"]').click();
      await flush();
      expect(mocks.changeAccount).toHaveBeenCalledWith(1);
      expect(calls.some((c) => c.method === 'finishPasskeyLogin')).toBe(false);

      // Case 2: new user on different DC -> setPasskeyLoginBaseDcId(4) + finishPasskeyLogin
      mocks.getUserIds.mockResolvedValueOnce([111]);
      navigator.credentials.get.mockResolvedValueOnce(makeCred(4, 999));
      host.querySelector('[data-testid="auth-passkey-button"]').click();
      await flush();
      expect(calls.some((c) => c.method === 'setPasskeyLoginBaseDcId' && c.args[0] === 4)).toBe(true);
      expect(calls.some((c) => c.method === 'finishPasskeyLogin')).toBe(true);
      expect(onToIm).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(navigator, 'credentials', {configurable: true, value: origCreds});
      globalThis.PublicKeyCredential = origParse;
    }
  });

  it('handles web token import and sign up', async() => {
    const onToIm = vi.fn();
    const calls = setupTelegramTransport({
      'appAccountManager.importWebTokenAuthorization': () => ({_: 'auth.authorization'}),
      'appAccountManager.signUp': () => ({_: 'auth.authorization'})
    });

    // Web token import
    handle = mountVueRegion({
      component: SignImportCard,
      props: {
        spec: {name: 'signImport', payload: {dcId: 2, token: 'tok', userId: 1, isTest: false, tgAddr: ''}},
        onNavigate: vi.fn(),
        onToIm
      },
      target: host
    });
    await flush();
    expect(calls.some((c) => c.method === 'importWebTokenAuthorization')).toBe(true);
    expect(onToIm).toHaveBeenCalledTimes(1);
    handle.unmount();

    // Sign up
    const signUpHost = document.createElement('div');
    document.body.append(signUpHost);
    handle = mountVueRegion({
      component: SignUpCard,
      props: {
        spec: {name: 'signUp', payload: {phone_number: '+1555', phone_code_hash: 'h1'}},
        onNavigate: vi.fn(),
        onToIm
      },
      target: signUpHost
    });
    await flush();
    const inputs = signUpHost.querySelectorAll('input');
    inputs[0].value = 'Jane';
    inputs[0].dispatchEvent(new Event('input'));
    await nextTick();
    signUpHost.querySelector('form').dispatchEvent(new Event('submit', {cancelable: true}));
    await flush();
    expect(calls.some((c) => c.method === 'signUp')).toBe(true);
    expect(onToIm).toHaveBeenCalledTimes(2);
    signUpHost.remove();
  });

  it('shows back button when adding a second account and restores saved auth state after reload', async() => {
    setupTelegramTransport({});
    mocks.getCurrentAccount.mockReturnValue(2);
    mocks.sessionGet.mockImplementation(async(key) => (key === 'previous_account' ? 1 : undefined));

    handle = mountVueRegion({
      component: AuthFlowHost,
      props: {initialCard: {name: 'signIn'}},
      target: host
    });
    await flush();
    const backBtn = host.querySelector('[data-testid="auth-back-button"]');
    expect(backBtn).not.toBeNull();
    backBtn.click();
    await flush();
    expect(mocks.changeAccount).toHaveBeenCalledWith(1);

    // Reload restoration across all saved authState variants
    expect(authStateToCardSpec({_: 'authStateSignIn'}).name).toBe('signIn');
    expect(authStateToCardSpec({_: 'authStateSignQr'}).name).toBe('signQR');
    expect(authStateToCardSpec({_: 'authStatePassword'}).name).toBe('password');
    expect(authStateToCardSpec({_: 'authStateAuthCode', sentCode: {phone_number: '+1'}}).name).toBe('authCode');
    expect(authStateToCardSpec({_: 'authStateSignUp', authCode: {phone_number: '+1'}}).name).toBe('signUp');
    expect(authStateToCardSpec({_: 'authStateSignImport', data: {token: 't'}}).name).toBe('signImport');

    const restoredHost = document.createElement('div');
    document.body.append(restoredHost);
    const restoredHandle = mountVueRegion({
      component: AuthFlowHost,
      props: {initialCard: authStateToCardSpec({_: 'authStatePassword'})},
      target: restoredHost
    });
    await flush();
    expect(restoredHost.querySelector('[data-testid="auth-password-card"]')).not.toBeNull();
    restoredHandle.unmount();
    restoredHost.remove();
  });
});
