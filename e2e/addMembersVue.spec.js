import { expect, test } from './fixtures';
test('migrates add-members selection and submits selected peers', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountAddMembersE2E } = await import(modulePath);
        mountAddMembersE2E();
    }, '/src/vue/settings/addMembersE2eHarness.js');
    await expect(page.getByTestId('add-members-tab')).toHaveCount(1);
    await page.evaluate(() => window.__addMembersVueE2E.rejectExternal());
    await expect.poll(() => page.evaluate(() => window.__addMembersVueE2E.closed)).toBe(0);
    await expect(page.getByText('Alice')).toBeVisible();
    await page.getByTestId('peer-selector-search').fill('Bob');
    await page.waitForTimeout(210);
    await expect(page.getByText('Bob')).toBeVisible();
    await expect(page.getByText('Alice')).toHaveCount(0);
    await page.getByTestId('peer-selector-row-18').press('Enter');
    await page.getByTestId('peer-selector-extra-bots').click();
    await expect(page.getByTestId('add-members-next')).toBeVisible();
    await page.getByTestId('add-members-next').click();
    await expect.poll(() => page.evaluate(() => window.__addMembersVueE2E.submitted.length)).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__addMembersVueE2E.submitted[0].peerIds)).toEqual([18]);
    await expect.poll(() => page.evaluate(() => [...window.__addMembersVueE2E.submitted[0].extras])).toEqual(['bots']);
    const cleanup = await page.evaluate(() => {
        const state = window.__addMembersVueE2E;
        state.destroy();
        return state.selectorDestroyed;
    });
    expect(cleanup).toBe(1);
    await expect(page.locator('.add-members-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
