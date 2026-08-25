import {expect, test} from './fixtures';

test('owns Chat Background actions, settings updates, and cleanup in Vue', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountChatBackgroundE2eHarness} = await import(modulePath);
    mountChatBackgroundE2eHarness();
  }, '/src/vue/settings/chatBackgroundE2eHarness.js');

  const surface = page.getByTestId('chat-background-settings');
  await expect(surface).toBeVisible();
  await expect(surface.getByTestId('chat-background-grid')).toHaveAttribute('aria-busy', 'false');
  await expect(surface.getByTestId('chat-background-wallpaper')).toHaveClass(/active/);
  await surface.getByTestId('chat-background-upload').click();
  await surface.getByTestId('chat-background-color').click();
  await surface.getByTestId('chat-background-reset').click();
  const blur = surface.getByTestId('chat-background-blur');
  await blur.focus();
  await page.keyboard.press('Space');
  await expect(blur).toBeChecked();
  await expect.poll(() => page.evaluate(() => window.__chatBackgroundE2E.getState())).toMatchObject({
    listenerCount: 1,
    openColor: 1,
    reset: 1,
    upload: 1
  });
  await page.evaluate(() => window.__chatBackgroundE2E.emitSettings());
  await expect(blur).toBeChecked();
  expect(await page.evaluate(() => window.__chatBackgroundE2E.exerciseRealBlurController())).toEqual({
    activeBlur: true,
    originalHasBlur: false,
    persisted: 1
  });
  await page.evaluate(() => window.__chatBackgroundE2E.destroy());
  await expect(surface).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
