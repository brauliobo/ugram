import {expect, test} from './fixtures';

test('mounts and drives the Vue/Pug chat audio plate without auth secrets', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountChatAudioE2E} = await import(modulePath);
    mountChatAudioE2E();
  }, '/src/components/chat/audioE2eHarness.ts');

  const plate = page.getByTestId('chat-audio-plate');
  await expect(plate).toBeVisible();
  await expect(page.getByTestId('chat-audio-title')).toContainText('E2E track');
  await expect(page.getByTestId('chat-audio-subtitle')).toContainText('E2E artist');

  await page.getByTestId('chat-audio-play').click();
  await expect(page.getByTestId('chat-audio-play')).toHaveClass(/pause/);

  await page.evaluate(() => (window as any).__chatAudioVueE2E.setCurrentTime(45));
  await expect(page.getByTestId('chat-audio-subtitle')).toContainText('00:45');
  await page.getByTestId('chat-audio-progress').locator('input').fill('0.5');
  await expect.poll(() => page.evaluate(() => (window as any).__chatAudioVueE2E.getState().progress)).toBeCloseTo(.5, 2);

  await page.getByTestId('chat-audio-rate').click();
  await expect(page.getByTestId('chat-audio-rate-menu')).toBeVisible();
  await expect(page.getByTestId('playback-speed-current')).toHaveText('1.0x');
  await expect(page.getByTestId('playback-speed-option-1.2')).toContainText('Medium');
  await page.getByTestId('playback-speed-option-1.2').click();
  await expect(page.getByTestId('chat-audio-rate')).toHaveClass(/active/);
  await expect.poll(() => page.evaluate(() => (window as any).__chatAudioVueE2E.getState().playbackRate)).toBe(1.2);

  await page.getByTestId('chat-audio-rate').click();
  await page.getByTestId('playback-speed-slider').fill('1.7');
  await expect.poll(() => page.evaluate(() => (window as any).__chatAudioVueE2E.getState().playbackRate)).toBe(1.7);
  await page.getByTestId('playback-speed-option-1.7').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('playback-speed-option-2')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('chat-audio-rate-menu')).toBeHidden();

  await page.getByTestId('chat-audio-volume').hover();
  await page.getByTestId('chat-audio-volume-range').fill('0.5');
  await expect.poll(() => page.evaluate(() => (window as any).__chatAudioVueE2E.getState().volume)).toBeCloseTo(.5, 2);
  await page.getByTestId('chat-audio-source').click();
  await expect.poll(() => page.evaluate(() => (window as any).__chatAudioVueE2E.isSourceOpened())).toBe(true);

  await page.getByTestId('chat-audio-close').click();
  await expect(plate).toBeHidden();

  await page.evaluate(() => (window as any).__chatAudioVueE2E.destroy());
  await expect(page.getByTestId('chat-audio-plate')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('.chat-audio-e2e-host').length)).toBe(0);
  expect(runtimeErrors).toEqual([]);
});
