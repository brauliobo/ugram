import { expect, test } from './fixtures';
test('migrates add-members selection and submits selected peers', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountAddMembersE2E } = await import(modulePath);
        mountAddMembersE2E();
    }, '/src/vue/settings/addMembersE2eHarness.js');
    await expect(page.getByTestId('add-members-tab')).toHaveCount(1);
    await page.getByTestId('add-members-peer-17').click();
    await expect(page.getByTestId('add-members-next')).toHaveClass(/is-visible/);
    await page.getByTestId('add-members-next').click();
    await expect.poll(() => page.evaluate(() => window.__addMembersVueE2E.submitted.length)).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__addMembersVueE2E.submitted[0].peerIds)).toEqual([17]);
    await page.evaluate(() => window.__addMembersVueE2E.destroy());
    await expect(page.locator('.add-members-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
