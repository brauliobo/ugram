import {expect, test} from './fixtures';

async function mount(page, mode) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async({modulePath, mode}) => {
    const {mountUserProfileDialogE2E} = await import(modulePath);
    mountUserProfileDialogE2E();
    window.__userProfileDialogE2E.open(mode);
  }, {
    modulePath: '/src/components/profile/userProfileDialogE2eHarness.js',
    mode
  });
  return page.locator('.popup-user-profile.active');
}

const latestAction = (page) => page.evaluate(() => window.__userProfileDialogE2E.getState().actions.at(-1));

test('contact profile routes every action through the pure controller boundary', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 1440, height: 900});
  let dialog = await mount(page, 'contact');
  await expect(dialog.getByRole('button', {name: 'Close'})).toBeVisible();
  await expect(dialog).toContainText('DC 4');
  await expect(dialog).toContainText('Posts');
  await expect(dialog).toContainText('7 items');
  await expect(dialog).toContainText('3 groups in common');
  await expect(dialog).not.toContainText('Add contact');

  await dialog.getByRole('button', {name: 'Mute'}).click();
  await expect(dialog.getByRole('button', {name: 'Unmute'})).toBeVisible();
  await expect.poll(latestAction.bind(null, page)).toMatchObject({action: 'toggleMute', value: true});

  await dialog.getByRole('button', {name: 'More'}).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveCount(3);
  await expect(menu).toContainText('Edit');
  await expect(menu).toContainText('Share contact');
  await expect(menu).toContainText('Report');
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('button', {name: 'More'})).toBeFocused();

  for(const [selector, action, value] of [
    ['.user-profile-dialog-row[aria-label="Posts"]', 'openSection', 'stories'],
    ['.user-profile-dialog-row[aria-label="Shared Media"]', 'openSection', 'media'],
    ['.user-profile-dialog-row[aria-label^="3 groups"]', 'openSection', 'groups']
  ]) {
    await dialog.locator(selector).click();
    await expect.poll(latestAction.bind(null, page)).toMatchObject({action, value});
    dialog = await reopen(page, 'contact');
  }

  await dialog.getByRole('button', {name: 'Block user'}).click();
  await expect.poll(latestAction.bind(null, page)).toMatchObject({action: 'block'});
  await dialog.getByRole('button', {name: 'More'}).click();
  await page.getByRole('menuitem', {name: 'Share contact'}).click();
  await expect.poll(latestAction.bind(null, page)).toMatchObject({action: 'share'});
  await dialog.getByRole('button', {name: 'More'}).click();
  await page.getByRole('menuitem', {name: 'Report'}).click();
  await expect.poll(latestAction.bind(null, page)).toMatchObject({action: 'report'});
  await dialog.getByRole('button', {name: 'More'}).click();
  await page.getByRole('menuitem', {name: 'Edit'}).click();
  await expect.poll(latestAction.bind(null, page)).toMatchObject({action: 'edit'});

  dialog = await reopen(page, 'contact');
  await dialog.getByRole('button', {name: 'Call'}).click();
  await expect.poll(latestAction.bind(null, page)).toMatchObject({action: 'call'});
  dialog = await reopen(page, 'contact');
  await dialog.getByRole('button', {name: 'Message'}).click();
  await expect.poll(latestAction.bind(null, page)).toMatchObject({action: 'message'});

  expect(runtimeErrors).toEqual([]);
});

async function reopen(page, mode) {
  await page.evaluate((nextMode) => window.__userProfileDialogE2E.open(nextMode), mode);
  const dialog = page.locator('.popup-user-profile.active');
  await expect(dialog).toBeVisible();
  return dialog;
}

test('non-contact profile exposes Add contact and remains responsive and keyboard closable', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 390, height: 720});
  let dialog = await mount(page, 'non-contact');
  const bounds = await dialog.locator('.popup-container').boundingBox();
  expect(bounds.width).toBeLessThanOrEqual(360);
  expect(bounds.width).toBeGreaterThanOrEqual(356);
  expect(bounds.height).toBeLessThanOrEqual(712);

  await expect(dialog).toContainText(/Add (?:to )?contacts?/i);
  await dialog.getByRole('button', {name: 'More'}).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveCount(1);
  await expect(menu).toContainText('Report');
  await expect(menu).not.toContainText('Edit');
  await expect(menu).not.toContainText('Share contact');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  dialog = await reopen(page, 'non-contact');
  const addContact = dialog.getByRole('button', {name: /Add (?:to )?contacts?/i});
  await addContact.focus();
  await page.keyboard.press('Enter');
  await expect.poll(latestAction.bind(null, page)).toMatchObject({action: 'addContact'});
  await expect(dialog).toHaveCount(0);

  expect(runtimeErrors).toEqual([]);
});
