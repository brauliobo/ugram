import { expect, test } from './fixtures';
test('migrates shared folder selection and invite-link actions without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountSharedFolderE2E } = await import(modulePath);
        mountSharedFolderE2E();
    }, '/src/vue/settings/sharedFolderE2eHarness.js');
    await expect(page.getByTestId('shared-folder-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('shared-folder-description')).toContainText('E2E shared folder');
    await expect(page.getByTestId('shared-peer--202')).toBeVisible();
    await expect(page.getByTestId('shared-peer--303')).toBeVisible();
    await expect(page.getByTestId('shared-peer--303')).toHaveClass(/cant-select/);
    await page.getByTestId('shared-peer-checkbox--404').evaluate((input) => {
        input.checked = true;
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => window.__sharedFolderVueE2E.selected)).toEqual([-202, -404]);
    await expect(page.getByTestId('shared-folder-confirm')).toBeVisible();
    await page.getByTestId('shared-folder-confirm').click();
    await expect.poll(() => page.evaluate(() => {
        const state = window.__sharedFolderVueE2E;
        return { saved: state.saved, closed: state.closed };
    })).toEqual({ saved: [-202, -404], closed: 1 });
    await page.getByTestId('shared-folder-delete-link').click();
    await expect.poll(() => page.evaluate(() => {
        const state = window.__sharedFolderVueE2E;
        return { deleted: state.deleted, closed: state.closed };
    })).toEqual({ deleted: 1, closed: 2 });
    await page.evaluate(() => window.__sharedFolderVueE2E.destroy());
    await expect(page.locator('.shared-folder-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
