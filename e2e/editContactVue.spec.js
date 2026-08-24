import { expect, test } from './fixtures';
test('migrates contact editing with manager loading, save, and cleanup without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountEditContactE2E } = await import(modulePath);
        mountEditContactE2E();
    }, '/src/vue/settings/editContactE2eHarness.js');
    await expect(page.getByTestId('edit-contact-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('edit-contact-first-name')).toHaveValue('Initial');
    await expect(page.getByTestId('edit-contact-last-name')).toHaveValue('Contact');
    await expect(page.getByTestId('edit-contact-save')).toBeHidden();
    await page.getByTestId('edit-contact-first-name').fill('Updated');
    await expect(page.getByTestId('edit-contact-save')).toBeVisible();
    await page.getByTestId('edit-contact-save').click();
    await expect.poll(() => page.evaluate(() => window.__editContactVueE2E.added)).toEqual({
        userId: 12,
        firstName: 'Updated',
        lastName: 'Contact',
        phone: '15551234567',
        sharePhone: true
    });
    await expect.poll(() => page.evaluate(() => window.__editContactVueE2E.closed)).toBe(1);
    await page.evaluate(() => window.__editContactVueE2E.destroy());
    await expect(page.locator('.edit-contact-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
