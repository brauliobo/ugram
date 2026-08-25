import {expect, test} from './fixtures';

async function installAuthMocks(page) {
  await page.addInitScript(() => {
    window.__authDirectVue = {
      confirmCalls: 0,
      getStateCalls: 0,
      passwordChecks: 0,
      recoveryCalls: 0,
      resetCalls: 0,
      signInCalls: 0,
      signUpCalls: 0,
      toImCalls: 0
    };
    window.__authE2EOnToIm = () => ++window.__authDirectVue.toImCalls;

    const install = () => {
      const managers = window.rootScope?.managers;
      if(!managers) {
        window.setTimeout(install, 0);
        return;
      }
      managers.appStateManager = {pushToState: async() => undefined};
      managers.timeManager = {getServerTimeOffset: async() => 0};
      managers.appProfileManager = {uploadProfilePhoto: async() => undefined};
      managers.passwordManager = {
        getState: async() => {
          ++window.__authDirectVue.getStateCalls;
          return {hint: 'correct horse'};
        },
        requestRecovery: async() => {
          ++window.__authDirectVue.recoveryCalls;
          return {email_pattern: 'e***@example.com'};
        },
        confirmPasswordResetEmail: async() => {
          if(++window.__authDirectVue.confirmCalls === 1) throw {type: 'CODE_INVALID'};
        },
        check: async() => {
          if(++window.__authDirectVue.passwordChecks === 1) throw {type: 'PASSWORD_HASH_INVALID'};
          return {_: 'auth.authorization'};
        }
      };
      managers.appAccountManager = {
        prepareSignIn: async() => ({country: 'US', this_dc: 2, nearest_dc: 2}),
        getSuggestedLanguageCode: async() => undefined,
        getPasskeyLoginOptions: async() => {
          throw new Error('passkeys disabled for auth e2e');
        },
        signIn: async() => {
          ++window.__authDirectVue.signInCalls;
          if(new URLSearchParams(location.search).has('cleanup')) {
            await new Promise((resolve) => window.setTimeout(resolve, 100));
            throw {type: 'PHONE_CODE_INVALID'};
          }
          if(window.__authDirectVue.signInCalls === 1) throw {type: 'PHONE_CODE_INVALID'};
          return {_: 'auth.authorizationSignUpRequired'};
        },
        resetLoginEmail: async(phoneNumber) => {
          ++window.__authDirectVue.resetCalls;
          return {
            _: 'auth.sentCode',
            type: {_: 'auth.sentCodeTypeSms', length: 6},
            phone_code_hash: 'resent-auth-code',
            phone_number: phoneNumber
          };
        },
        signUp: async() => {
          if(++window.__authDirectVue.signUpCalls === 1) throw {type: 'FIRSTNAME_INVALID'};
          return {_: 'auth.authorization'};
        },
        deleteAccount: async() => undefined
      };
      window.__authDirectVue.ready = true;
    };
    install();
  });
}

async function openCard(page, card, extra = '') {
  await installAuthMocks(page);
  await page.goto(`./?test=1&authCard=${card}${extra}`, {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__authDirectVue?.ready === true);
}

async function authState(page) {
  return page.evaluate(() => ({...window.__authDirectVue}));
}

test('code card handles validation error, retry success, and native one-time-code input', async({page, runtimeErrors}) => {
  await openCard(page, 'authCode');
  const input = page.getByTestId('auth-code-input');
  await expect(input).toHaveAttribute('autocomplete', 'one-time-code');
  await input.fill('123456');
  await expect(page.getByTestId('auth-code-error')).not.toBeEmpty();
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await input.fill('654321');
  await expect(page.getByTestId('auth-sign-up-card')).toBeVisible();
  expect((await authState(page)).signInCalls).toBe(2);
  expect(runtimeErrors).toEqual([]);
});

test('code card resends ready email codes and cancels pending work after back', async({page, runtimeErrors}) => {
  await openCard(page, 'authCode', '&authCodeType=email&resend=ready');
  await expect.poll(async() => (await authState(page)).resetCalls).toBe(1);
  await expect(page.getByTestId('auth-code-input')).toBeEnabled();

  await page.goto('./?test=1&authCard=authCode&cleanup=1', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__authDirectVue?.ready === true);
  await page.getByTestId('auth-code-input').fill('123456');
  await page.getByTestId('auth-edit-phone').click();
  await expect(page.getByTestId('auth-sign-in')).toBeVisible();
  await page.waitForTimeout(150);
  await expect(page.getByTestId('auth-sign-in')).toBeVisible();
  expect(runtimeErrors).toEqual([]);
});

test('email recovery handles invalid and successful codes and supports cancel', async({page, runtimeErrors}) => {
  await openCard(page, 'emailRecover');
  const input = page.getByTestId('auth-email-recover-code-input');
  await input.fill('111111');
  await expect(page.getByTestId('auth-email-recover-error')).not.toBeEmpty();
  await expect(input).toHaveValue('');
  await input.fill('222222');
  await expect.poll(async() => (await authState(page)).toImCalls).toBe(1);

  await page.reload({waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__authDirectVue?.ready === true);
  await page.getByTestId('auth-email-recover-cancel').click();
  await expect(page.getByTestId('auth-password-card')).toBeVisible();
  expect(runtimeErrors).toEqual([]);
});

test('sign-up validates names, reports manager errors, and completes on retry', async({page, runtimeErrors}) => {
  await openCard(page, 'signUp');
  const firstName = page.getByTestId('auth-sign-up-first-name');
  const lastName = page.getByTestId('auth-sign-up-last-name');
  await page.getByTestId('auth-sign-up-submit').click();
  await expect(firstName).toHaveClass(/error/);
  await firstName.fill(' Ada ');
  await lastName.fill(' Lovelace ');
  await expect(page.getByTestId('auth-sign-up-title')).toHaveText('Ada Lovelace');
  await page.getByTestId('auth-sign-up-submit').click();
  await expect.poll(async() => (await authState(page)).signUpCalls).toBe(1);
  await expect(page.getByTestId('auth-sign-up-submit')).toBeEnabled();
  await firstName.fill('Ada');
  await page.getByTestId('auth-sign-up-submit').click();
  await expect.poll(async() => (await authState(page)).toImCalls).toBe(1);
  expect((await authState(page)).signUpCalls).toBe(2);
  expect(runtimeErrors).toEqual([]);
});

test('password handles visibility, invalid retry, recovery back, success, and interval cleanup', async({page, runtimeErrors}) => {
  await openCard(page, 'password');
  const input = page.getByTestId('auth-password-input');
  await expect(input).toHaveAttribute('type', 'password');
  await page.getByTestId('auth-password-visibility').click();
  await expect(input).toHaveAttribute('type', 'text');
  await input.fill('wrong');
  await expect(page.getByTestId('auth-password-submit')).toBeEnabled();
  await page.getByTestId('auth-password-submit').click();
  await expect(input).toHaveClass(/error/);
  await expect(input).toBeFocused();
  await input.fill('correct');
  await page.getByTestId('auth-password-submit').click();
  await expect.poll(async() => (await authState(page)).toImCalls).toBe(1);

  await page.reload({waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__authDirectVue?.ready === true);
  await page.getByTestId('auth-forgot-password').locator('a').click();
  await expect(page.getByTestId('auth-email-recover-card')).toBeVisible();
  const callsAfterUnmount = (await authState(page)).getStateCalls;
  await page.waitForTimeout(10500);
  expect((await authState(page)).getStateCalls).toBe(callsAfterUnmount);
  await page.getByTestId('auth-email-recover-cancel').click();
  await expect(page.getByTestId('auth-password-card')).toBeVisible();
  expect(runtimeErrors).toEqual([]);
});

test('owned auth cards stay contained on phones and tablets and keep codes LTR in RTL', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 360, height: 640});
  await openCard(page, 'authCode');
  await page.evaluate(() => document.documentElement.dir = 'rtl');
  const input = page.getByTestId('auth-code-input');
  await expect(input).toHaveAttribute('dir', 'ltr');
  expect(await input.evaluate((element) => element.parentElement.children.length)).toBe(7);
  const phoneBox = await page.getByTestId('auth-code-card').boundingBox();
  expect(phoneBox.x).toBeGreaterThanOrEqual(0);
  expect(phoneBox.x + phoneBox.width).toBeLessThanOrEqual(360);

  await page.setViewportSize({width: 768, height: 1024});
  const tabletBox = await page.getByTestId('auth-code-card').boundingBox();
  expect(tabletBox.x).toBeGreaterThanOrEqual(0);
  expect(tabletBox.x + tabletBox.width).toBeLessThanOrEqual(768);
  expect(runtimeErrors).toEqual([]);
});
