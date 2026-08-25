import {expect, test} from './fixtures';

test('edits and validates a contact through native Vue controls', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountEditContactE2E} = await import(modulePath);
    mountEditContactE2E();
  }, '/src/vue/settings/editContactE2eHarness.js');
  await expect(page.getByTestId('edit-contact-tab')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('edit-contact-first-name')).toHaveValue('Initial');
  await expect(page.getByTestId('edit-contact-note')).toHaveValue('Remember this');
  await expect(page.getByTestId('edit-contact-save')).toBeHidden();
  await page.getByTestId('edit-contact-first-name').fill('');
  await expect(page.getByTestId('edit-contact-first-name')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId('edit-contact-save')).toBeHidden();
  await page.getByTestId('edit-contact-first-name').fill('Updated');
  await page.getByTestId('edit-contact-note').fill('Updated note');
  await expect(page.getByTestId('edit-contact-save')).toBeVisible();
  await page.getByTestId('edit-contact-note').press('Control+Enter');
  await expect.poll(() => page.evaluate(() => window.__editContactVueE2E.added)).toEqual({
    userId: 12,
    firstName: 'Updated',
    lastName: 'Contact',
    phone: '15551234567',
    sharePhone: null
  });
  await expect.poll(() => page.evaluate(() => window.__editContactVueE2E.closed)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__editContactVueE2E.note)).toEqual({
    userId: 12,
    note: {_: 'textWithEntities', text: 'Updated note', entities: []}
  });
  await page.evaluate(() => window.__editContactVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

test('preserves contact actions and mobile geometry', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountEditContactE2E} = await import(modulePath);
    mountEditContactE2E();
  }, '/src/vue/settings/editContactE2eHarness.js');
  await expect(page.getByTestId('edit-contact-tab')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('edit-contact-notifications').click();
  await page.getByTestId('edit-contact-set-photo').click();
  await expect.poll(() => page.evaluate(() => window.__editContactVueE2E.notifications)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__editContactVueE2E.photos)).toEqual(['set']);
  await page.getByTestId('edit-contact-delete').click();
  await expect.poll(() => page.evaluate(() => window.__editContactVueE2E.deleted)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__editContactVueE2E.closed)).toBe(1);
  const box = await page.getByTestId('edit-contact-tab').boundingBox();
  expect(box.width).toBeLessThanOrEqual(390);
  await page.evaluate(() => window.__editContactVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

test('keeps contact editing contained and labelled on an RTL tablet', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 820, height: 1180});
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    document.documentElement.dir = 'rtl';
    const {mountEditContactE2E} = await import(modulePath);
    mountEditContactE2E();
  }, '/src/vue/settings/editContactE2eHarness.js');
  const tab = page.getByTestId('edit-contact-tab');
  const firstName = page.getByTestId('edit-contact-first-name');
  await expect(firstName).toBeFocused();
  await expect(firstName).toHaveAttribute('required', '');
  const tabBox = await tab.boundingBox();
  const inputBox = await firstName.boundingBox();
  expect(inputBox.x).toBeGreaterThanOrEqual(tabBox.x);
  expect(inputBox.x + inputBox.width).toBeLessThanOrEqual(tabBox.x + tabBox.width + 1);
  await page.evaluate(() => {
    window.__editContactVueE2E.destroy();
    document.documentElement.dir = '';
  });
  expect(runtimeErrors).toEqual([]);
});

test('adds a contact with an explicit phone-sharing choice', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountEditContactE2E} = await import(modulePath);
    mountEditContactE2E({isNew: true});
  }, '/src/vue/settings/editContactE2eHarness.js');
  await expect(page.getByTestId('edit-contact-share-phone-section')).toBeVisible();
  await page.getByTestId('edit-contact-share-phone').click();
  await page.getByTestId('edit-contact-save').click();
  await expect.poll(() => page.evaluate(() => window.__editContactVueE2E.added?.sharePhone)).toBe(false);
  await page.evaluate(() => window.__editContactVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});
