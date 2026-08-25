import {expect, test as base} from '@playwright/test';

const SOURCE = /components\/popups\/(?:DatePicker|Password|PickCountry|CreateContact|datePicker|password|pickCountry|createContact|popupBatch2)/;
const test = base.extend({
  runtimeErrors: async({page}, use) => {
    const errors = [];
    page.on('console', (message) => {
      if(message.type() === 'error' && SOURCE.test(message.text())) errors.push(message.text());
    });
    page.on('pageerror', (error) => {
      const message = error.stack || error.message;
      if(SOURCE.test(message)) errors.push(message);
    });
    await use(errors);
    expect(errors).toEqual([]);
  }
});

async function mount(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountPopupBatch2E2E} = await import(modulePath);
    mountPopupBatch2E2E();
  }, '/src/components/popups/popupBatch2E2eHarness.js');
}

test('enforces calendar bounds, navigation, selection, Escape, and focus restoration', async({page, runtimeErrors}) => {
  await mount(page);
  await page.getByTestId('popup-batch2-launcher').focus();
  await page.evaluate(() => window.__popupBatch2E2E.showDate());
  const popup = page.getByTestId('fixture-date');
  await expect(popup).toBeVisible();
  await expect(popup.getByRole('button', {name: /August 9, 2026/i})).toBeDisabled();
  await popup.getByRole('button', {name: /August 14, 2026/i}).click();
  await page.getByTestId('date-picker-confirm').click();
  await expect(popup).toBeHidden();
  await expect(page.getByTestId('popup-batch2-launcher')).toBeFocused();
  const expectedTimestamp = await page.evaluate(() => Math.floor(new Date(2026, 7, 14).getTime() / 1000));
  await expect.poll(() => page.evaluate(() => window.__popupBatch2E2E.calls)).toContain(`date:${expectedTimestamp}`);
  expect(runtimeErrors).toEqual([]);
});

test('keeps invalid and pending password attempts safe and retryable', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__popupBatch2E2E.showPassword());
  const popup = page.getByTestId('fixture-password');
  await expect(page.getByTestId('password-popup-input')).toBeFocused();
  await page.getByTestId('password-popup-input').fill('wrong');
  await page.getByTestId('fixture-password-confirm').click();
  await expect(popup.getByRole('alert')).toBeVisible();
  await page.evaluate(() => window.__popupBatch2E2E.allowPassword());
  await page.getByTestId('password-popup-input').fill('right');
  await page.getByTestId('fixture-password-confirm').click();
  await expect(popup).toHaveAttribute('aria-busy', 'true');
  await page.keyboard.press('Escape');
  await expect(popup).toBeVisible();
  await page.evaluate(() => window.__popupBatch2E2E.resolvePassword());
  await expect(popup).toBeHidden();
  expect(runtimeErrors).toEqual([]);
});

test('filters and keyboard-selects countries with a limit', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__popupBatch2E2E.showCountries(1));
  const popup = page.getByTestId('fixture-countries');
  const search = popup.getByRole('searchbox');
  await search.fill('bra');
  await search.press('Enter');
  await page.getByTestId('fixture-countries-save').click();
  await expect.poll(() => page.evaluate(() => window.__popupBatch2E2E.calls)).toContain('countries:BR');
  expect(runtimeErrors).toEqual([]);
});

test('mirrors calendar flow and range geometry in RTL', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__popupBatch2E2E.showDate(true));
  const popup = page.getByTestId('fixture-date');
  await expect(popup).toHaveAttribute('dir', 'rtl');
  const tenth = await popup.getByRole('button', {name: /August 10, 2026/i}).boundingBox();
  const eleventh = await popup.getByRole('button', {name: /August 11, 2026/i}).boundingBox();
  expect(eleventh.x).toBeLessThan(tenth.x);
  expect(runtimeErrors).toEqual([]);
});

test('validates contacts and stays open when the user is not registered', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__popupBatch2E2E.showContact());
  const popup = page.getByTestId('fixture-contact');
  await page.getByTestId('fixture-contact-add').click();
  await expect(popup.locator('[name="create-contact-name"]')).toBeFocused();
  await expect(popup).toHaveAttribute('aria-busy', 'false');
  await popup.locator('[name="create-contact-name"]').fill('Ada');
  await popup.locator('[name="create-contact-lastname"]').fill('Lovelace');
  await popup.locator('[name="create-contact-phone"]').fill('+44 20 7946 0958');
  await page.getByTestId('fixture-contact-add').click();
  await expect(popup).toBeVisible();
  await expect(popup).toHaveAttribute('aria-busy', 'false');
  await expect(popup.locator('[name="create-contact-name"]')).toHaveValue('Ada');
  await expect(popup.locator('[name="create-contact-lastname"]')).toHaveValue('Lovelace');
  await expect(popup.locator('[name="create-contact-phone"]')).toHaveValue('+44 20 7946 0958');
  await expect.poll(() => page.evaluate(() => window.__popupBatch2E2E.calls.filter((call) => call.startsWith('contact:')).length)).toBe(1);
  expect(runtimeErrors).toEqual([]);
});

test('imports a registered contact and closes', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__popupBatch2E2E.allowContact());
  await page.evaluate(() => window.__popupBatch2E2E.showContact());
  const popup = page.getByTestId('fixture-contact');
  await popup.locator('[name="create-contact-name"]').fill('Ada');
  await popup.locator('[name="create-contact-lastname"]').fill('Lovelace');
  await popup.locator('[name="create-contact-phone"]').fill('+44 20 7946 0958');
  await page.getByTestId('fixture-contact-add').click();
  await expect.poll(() => page.evaluate(() => window.__popupBatch2E2E.calls.filter((call) => call.startsWith('contact:')).length)).toBe(1);
  await expect(popup).toBeHidden();
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [{name: 'phone', width: 390, height: 844}, {name: 'tablet', width: 820, height: 1180}]) {
  test(`keeps date and contact dialogs inside the ${viewport.name} viewport`, async({page, runtimeErrors}) => {
    await page.setViewportSize(viewport);
    await mount(page);
    for(const show of ['showDate', 'showContact']) {
      await page.evaluate((method) => window.__popupBatch2E2E[method](), show);
      const popup = page.getByTestId(show === 'showDate' ? 'fixture-date' : 'fixture-contact');
      const box = await popup.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
      await page.keyboard.press('Escape');
      await expect(popup).toBeHidden();
      await expect(popup).toHaveCount(0);
    }
    expect(runtimeErrors).toEqual([]);
  });
}
