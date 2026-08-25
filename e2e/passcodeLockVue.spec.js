import {expect, test} from './fixtures';

test('activates every passcode setting and passkey action through native Vue', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountPasscodeLockE2E} = await import(modulePath);
    mountPasscodeLockE2E();
  }, '/src/vue/settings/passcodeLockE2eHarness.js');

  const disabled = page.locator('.passcode-lock-disabled-e2e-host');
  const enabled = page.locator('.passcode-lock-enabled-e2e-host');
  const passkeys = page.locator('.passkeys-e2e-host');
  const input = page.getByTestId('passcode-enter-input');
  const submit = page.getByTestId('passcode-enter-submit');

  await expect(disabled.getByTestId('passcode-lock-turn-on')).toBeVisible();
  await expect(enabled.getByTestId('passcode-lock-enabled')).toBeVisible();

  await disabled.getByTestId('passcode-lock-turn-on').click();
  await expect(input).toHaveAttribute('type', 'password');
  await page.getByTestId('passcode-enter-visibility').click();
  await expect(input).toHaveAttribute('type', 'text');
  await page.getByTestId('passcode-enter-visibility').click();
  await input.fill('2468');
  await submit.click();
  await input.fill('1111');
  await submit.click();
  await expect(page.getByTestId('passcode-enter-error')).toBeVisible();
  await input.fill('2468');
  await submit.click();
  await expect.poll(() => page.evaluate(() => window.__passcodeLockVueE2E.guarded)).toContain('enter');
  await expect(page.getByTestId('passcode-enter-password')).toHaveCount(0);

  await enabled.getByTestId('passcode-lock-change').click();
  await input.fill('1357');
  await submit.click();
  await input.fill('1357');
  await submit.click();
  await expect(page.getByTestId('passcode-enter-password')).toHaveCount(0);

  await enabled.getByTestId('passcode-lock-turn-off').click();
  await expect.poll(() => page.evaluate(() => window.__passcodeLockVueE2E.log.filter((entry) => entry === 'confirm:disable').length)).toBe(1);
  await enabled.getByTestId('passcode-lock-turn-off').click();
  await expect.poll(() => page.evaluate(() => window.__passcodeLockVueE2E.log)).toContain('passcode:disable');

  await enabled.getByTestId('passcode-lock-auto-lock').click();
  await page.locator('[data-testid="passcode-auto-lock-option"][data-value="15"]').click();
  await enabled.getByTestId('passcode-shortcut-key-Alt').click();
  await enabled.getByTestId('passcode-lock-shortcut-toggle').click();

  await expect(passkeys.getByTestId('passkey-row-preview-key')).toBeVisible();
  await passkeys.getByTestId('passkey-create').click();
  await expect(passkeys.getByTestId('passkey-row-created-key')).toBeVisible();
  await passkeys.getByTestId('passkey-row-preview-key').click();
  await expect(passkeys.getByTestId('passkey-row-preview-key')).toHaveCount(0);

  const log = await page.evaluate(() => window.__passcodeLockVueE2E.log);
  expect(log).toEqual(expect.arrayContaining([
    'passcode:enable',
    'passcode:change',
    'passcode:disable',
    'setting:autoLockTimeoutMins:15',
    'setting:lockShortcutEnabled:false',
    'setting:lockShortcut:Ctrl+Alt',
    'passkey:create',
    'confirm:passkey-delete',
    'passkey:delete:preview-key'
  ]));

  await page.evaluate(() => window.__passcodeLockVueE2E.destroy());
  await expect(page.getByTestId('passcode-lock-settings')).toHaveCount(0);
  await expect(page.getByTestId('passkeys-settings')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
