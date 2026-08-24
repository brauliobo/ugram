import {expect, test} from './fixtures';

test('mounts both Vue call-settings modes, exercises the picker, and cleans up without secrets', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountCallSettingsE2E} = await import(modulePath);
    mountCallSettingsE2E();
  }, '/src/vue/call/callSettingsE2eHarness.ts');

  const group = page.locator('[data-testid="call-settings-popup"][data-mode="group"]');
  const p2p = page.locator('[data-testid="call-settings-popup"][data-mode="p2p"]');
  await expect(group).toBeVisible();
  await expect(p2p).toBeVisible();
  await expect(group.getByTestId('call-settings-join-muted-section')).toBeVisible();
  const joinMuted = group.getByTestId('call-settings-join-muted').locator('input');
  await expect(joinMuted).toBeChecked();
  await expect(group.getByTestId('call-settings-invite-section')).toBeVisible();
  await expect(group.getByTestId('call-settings-end')).toContainText('End Video Chat');
  await expect(p2p.getByTestId('call-settings-join-muted-section')).toHaveCount(0);
  await expect(p2p.getByTestId('call-settings-invite-section')).toHaveCount(0);
  await expect(p2p.getByTestId('call-settings-end')).toContainText('End Call');
  await expect(group.getByTestId('call-settings-speakers')).toContainText('Desk speakers');
  await expect(group.getByTestId('call-settings-microphone')).toContainText('Desk microphone');
  await expect(group.getByTestId('call-settings-camera')).toContainText('Front Camera');
  await expect(group.getByTestId('call-settings-microphone-meter')).toBeVisible();
  await expect(group.getByTestId('call-settings-camera-preview')).toBeVisible();

  await group.getByTestId('call-settings-join-muted').click();
  await expect(joinMuted).not.toBeChecked();
  await expect.poll(() => page.evaluate(() => (window as any).__callSettingsVueE2E.getState().groupJoinMuted)).toBe(false);

  await group.getByTestId('call-settings-speakers').click();
  const picker = page.locator('.rtmp-output-popup');
  await expect(picker).toBeVisible();
  await expect(picker).toHaveAttribute('data-device-kind', 'audiooutput');
  await picker.locator('.popup-close').click();
  await expect(picker).toHaveCount(0);

  await page.evaluate(() => (window as any).__callSettingsVueE2E.destroy());
  await expect(page.getByTestId('call-settings-popup')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as any).__callSettingsVueE2E)).toBeUndefined();
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('.call-settings-e2e-host').length)).toBe(0);
  expect(runtimeErrors).toEqual([]);
});
