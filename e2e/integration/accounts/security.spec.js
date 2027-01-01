import {settingsState} from '../../../src/tests/telegramApi/world/settings';
import {expect, test} from '../telegram';

async function openPrivacy({page, telegram, boot}, setup) {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  setup(world, alice);
  await boot([alice]);
  await page.locator('.sidebar-tools-button').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Settings'}).click();
  await page.getByTestId('settings-row-privacy').click();
}

test('registers a platform passkey and confirms deletion of that credential', async({page, telegram, boot}) => {
  const client = await page.context().newCDPSession(page);
  await client.send('WebAuthn.enable');
  await client.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true
    }
  });
  await openPrivacy({page, telegram, boot}, (world) => {
    world.appConfig = {settings_display_passkeys: true, passkeys_account_passkeys_max: 3};
  });
  await page.getByTestId('privacy-row-passkeys').click();
  await expect(page.getByTestId('passkey-feature-create')).toBeVisible();
  await page.getByTestId('passkey-feature-create').click();
  const row = page.getByText('Platform passkey', {exact: true});
  await expect(row).toBeVisible();
  const {credential} = telegram.requestsOf('account.registerPasskey')[0].params;
  expect(credential.response._).toBe('inputPasskeyResponseRegister');
  await row.click();
  await expect(page.locator('.popup-button', {hasText: 'Delete'})).toBeVisible();
  expect(telegram.requestsOf('account.deletePasskey')).toHaveLength(0);
  await page.locator('.popup-button', {hasText: 'Delete'}).click();
  await expect(row).toHaveCount(0);
  expect(telegram.requestsOf('account.deletePasskey')[0].params.id).toBe(credential.id);
});

test('changes the login email only after Telegram accepts the address and code', async({page, telegram, boot}) => {
  await openPrivacy({page, telegram, boot}, (world, alice) => {
    alice.loginEmail = {pattern: 'a***@example.com', resetPeriod: 86400};
  });
  telegram.failNext('account.sendVerifyEmailCode', 'EMAIL_NOT_ALLOWED');
  await page.getByTestId('privacy-row-login-email').click();
  const email = page.getByTestId('login-email-input');
  await email.fill('unavailable@example.com');
  await page.getByTestId('login-email-continue').click();
  await expect(page.getByTestId('login-email-error')).toBeVisible();
  await email.fill('alice@example.com');
  await page.getByTestId('login-email-continue').click();
  const code = page.getByTestId('login-email-code').locator('input');
  await code.fill('000000');
  await expect(page.getByTestId('login-email-code-error')).toBeVisible();
  await code.fill('123456');
  await expect(page.getByTestId('login-email-code-step')).toBeHidden();
  expect(telegram.requestsOf('account.sendVerifyEmailCode')[1].params).toMatchObject({
    email: 'alice@example.com', purpose: {_: 'emailVerifyPurposeLoginChange'}
  });
  expect(telegram.requestsOf('account.verifyEmail').map(({params}) => params.verification.code))
  .toEqual(['000000', '123456']);
});

test('keeps sensitive content off when the age check is dismissed', async({page, telegram, boot}) => {
  await openPrivacy({page, telegram, boot}, (world, alice) => {
    world.appConfig = {need_age_video_verification: true, verify_age_country: 'GB'};
    settingsState(world, alice.id).contentSettings.pFlags.sensitive_can_change = true;
  });
  const toggle = page.getByTestId('privacy-sensitive-toggle');
  await toggle.click();
  await expect(page.getByTestId('age-verification-action')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('age-verification-action')).toBeHidden();
  await expect(toggle.locator('input')).not.toBeChecked();
  expect(telegram.requestsOf('account.setContentSettings')).toHaveLength(0);
});
