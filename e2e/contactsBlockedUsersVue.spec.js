import { expect, test } from './fixtures';
test('mounts both migrated sidebar leaves and updates their lists without auth secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountContactsBlockedUsersE2E } = await import(modulePath);
        mountContactsBlockedUsersE2E();
    }, '/src/components/sidebarLeft/tabs/contactsBlockedUsersE2eHarness.js');
    await expect(page.getByTestId('contacts-tab')).toBeVisible();
    await expect(page.locator('[aria-label="Search contacts"]')).toBeVisible();
    await expect(page.locator('[aria-label="Add contact"]')).toHaveAttribute('tabindex', '0');
    await expect(page.locator('[data-testid="contacts-list"] [data-peer-id]')).toHaveCount(3);
    await expect(page.getByTestId('blocked-users-tab')).toBeVisible();
    await expect(page.locator('[data-testid="blocked-users-list"] [data-peer-id]')).toHaveCount(1);
    await page.locator('.input-search-input').fill('Ada');
    await expect(page.locator('[data-testid="contacts-list"] [data-peer-id]')).toHaveCount(1);
    await page.evaluate(() => window.__contactsBlockedUsersVueE2E.dispatchPeerBlock(22, true));
    await expect(page.locator('[data-testid="blocked-users-list"] [data-peer-id]')).toHaveCount(2);
    await page.evaluate(() => window.__contactsBlockedUsersVueE2E.dispatchPeerBlock(21, false));
    await expect(page.locator('[data-testid="blocked-users-list"] [data-peer-id]')).toHaveCount(1);
    await page.evaluate(() => window.__contactsBlockedUsersVueE2E.destroy());
    await expect(page.locator('.contacts-e2e-host, .blocked-users-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
