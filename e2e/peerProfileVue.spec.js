import {expect, test} from './fixtures';

test('renders profile details, avatar actions, and cleans up repeated Vapor mounts', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountPeerProfileE2E} = await import(modulePath);
    mountPeerProfileE2E();
  }, '/src/components/profile/peerProfileE2eHarness.js');

  const profile = page.getByTestId('peer-profile');
  await expect(profile).toBeVisible();
  await expect(profile).toContainText('Aline');
  await expect(profile).toContainText('Deterministic profile details');
  await expect(profile).toContainText('@aline_santos');
  await expect(profile).toContainText('Profile theme');
  await expect(profile.getByTestId('peer-profile-pinned-gifts')).toBeVisible();
  await expect(profile.getByTestId('peer-profile-stories')).toBeVisible();
  await expect(profile.getByTestId('peer-profile-linked-community')).toHaveCount(0);

  await profile.locator('[data-profile-action="birthday"]').click();
  await profile.locator('.profile-avatar-button').click();
  await profile.locator('[data-profile-action="message"]').click();
  await profile.locator('[data-profile-action="call"]').click();
  await profile.locator('[data-profile-action="mute"]').click();
  await profile.locator('[data-profile-action="more"]').click();
  await expect(profile.locator('.profile-more-menu')).toBeVisible();
  await profile.locator('.profile-more-menu button').filter({hasText: 'QR'}).click();

  await expect.poll(() => page.evaluate(() => window.__peerProfileE2E.actionCounts)).toMatchObject({
    birthday: 1,
    call: 1,
    message: 1,
    openAvatar: 1,
    qr: 1,
    toggleMute: 1
  });

  await page.evaluate(() => window.__peerProfileE2E.mountAgain());
  await expect(page.getByTestId('peer-profile')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.__peerProfileE2E.mountedCount())).toBe(1);
  await page.evaluate(() => window.__peerProfileE2E.destroy());
  await expect(page.locator('[data-vue-mount-owner="peer-profile"]')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
