import { expect, test } from './fixtures';
test('mounts and exercises the Vue chat translation plate without auth secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountChatTranslationPlateE2E } = await import(modulePath);
        mountChatTranslationPlateE2E();
    }, '/src/components/chat/translationE2eHarness.js');
    const plate = page.getByTestId('chat-translation-plate');
    const menu = page.getByTestId('chat-translation-menu');
    await expect(plate).toBeVisible();
    await expect(page.getByTestId('chat-translation-primary')).toContainText('Translate to English');
    await page.getByTestId('chat-translation-menu-button').click();
    await expect(menu).toBeVisible();
    await page.getByTestId('chat-translation-language').click();
    await expect(page.getByTestId('chat-translation-primary')).toContainText('Translate to German');
    await page.getByTestId('chat-translation-primary').click();
    await expect(page.getByTestId('chat-translation-primary')).toContainText('Show original');
    await page.getByTestId('chat-translation-menu-button').click();
    await page.getByTestId('chat-translation-do-not-translate').click();
    await expect(plate).toHaveClass(/hide/);
    expect(runtimeErrors).toEqual([]);
});
