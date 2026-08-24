import { expect, test } from './fixtures';
test('mounts a Vue SFC with a Pug template during the Solid coexistence phase', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    const smoke = page.getByTestId('vue-coexistence-smoke');
    await expect(smoke).toBeVisible();
    const button = smoke.getByRole('button');
    await expect(button).toHaveText('Clicked 0 times');
    await button.click();
    await expect(button).toHaveText('Clicked 1 times');
    expect(runtimeErrors).toEqual([]);
});
