import {expect, test} from './fixtures';

async function mount(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountChatAudioE2E} = await import(modulePath);
    mountChatAudioE2E();
  }, '/src/components/chat/audioE2eHarness.js');
  return page.getByTestId('chat-audio-plate');
}

test('drives complete Vue/Pug chat audio playback without auth secrets', async({page, runtimeErrors}) => {
  const plate = await mount(page);
  await expect(plate).toBeVisible();
  await expect(page.getByTestId('chat-audio-title')).toContainText('E2E track');
  await expect(page.getByTestId('chat-audio-subtitle')).toContainText('E2E artist');
  await page.getByTestId('chat-audio-previous').click();
  await page.getByTestId('chat-audio-next').click();
  await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.getCalls())).toMatchObject({previous: 1, next: 1});
  await page.getByTestId('chat-audio-play').click();
  await expect(page.getByTestId('chat-audio-play')).toHaveClass(/pause/);
  await page.getByTestId('chat-audio-play').click();
  await expect(page.getByTestId('chat-audio-play')).toHaveClass(/play/);
  await page.getByTestId('chat-audio-play').click();
  await page.evaluate(() => window.__chatAudioVueE2E.setCurrentTime(45));
  await expect(page.getByTestId('chat-audio-subtitle')).toContainText('00:45');
  await page.getByTestId('chat-audio-progress').locator('input').fill('0.5');
  await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.getState().progress)).toBeCloseTo(.5, 2);
  for(const preset of [.5, 1, 1.2, 1.5, 1.7, 2]) {
    if(await page.getByTestId('chat-audio-rate').getAttribute('aria-expanded') === 'false') {
      await page.getByTestId('chat-audio-rate').click();
    }
    await expect(page.getByTestId('playback-speed-menu')).toBeVisible();
    await page.getByTestId(`playback-speed-option-${preset}`).click();
    await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.getState().playbackRate)).toBe(preset);
  }
  if(await page.getByTestId('chat-audio-rate').getAttribute('aria-expanded') === 'false') {
    await page.getByTestId('chat-audio-rate').click();
  }
  await page.getByTestId('playback-speed-slider').fill('2.5');
  await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.getState().playbackRate)).toBe(2.5);
  await page.getByTestId('playback-speed-slider').fill('0.5');
  await page.getByTestId('playback-speed-option-1.7').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('playback-speed-option-2')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('chat-audio-rate-menu')).toBeHidden();
  await expect(page.getByTestId('chat-audio-rate')).toBeFocused();
  await page.keyboard.press('Alt++');
  await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.getState().playbackRate)).toBe(1);
  await page.keyboard.press('Alt+-');
  await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.getState().playbackRate)).toBe(.5);
  await page.getByTestId('chat-audio-volume').click();
  await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.getState().muted)).toBe(true);
  await page.getByTestId('chat-audio-volume-range').fill('0.5');
  await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.getState())).toMatchObject({volume: .5, muted: false});
  for(const expected of [true, true, false]) {
    await page.getByTestId('chat-audio-repeat').click();
    await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.getState().repeatActive)).toBe(expected);
  }
  await page.evaluate(() => window.__chatAudioVueE2E.setPlaybackParams({playbackRate: 1.7}));
  await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.getState().playbackRate)).toBe(1.7);
  await page.getByTestId('chat-audio-source').click();
  await expect.poll(() => page.evaluate(() => window.__chatAudioVueE2E.isSourceOpened())).toBe(true);
  await page.getByTestId('chat-audio-close').click();
  await expect(plate).toBeHidden();
  await page.evaluate(() => window.__chatAudioVueE2E.destroy());
  await expect(page.getByTestId('chat-audio-plate')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => ({hosts: document.querySelectorAll('.chat-audio-e2e-host').length, body: document.body.classList.contains('is-pinned-audio-shown')}))).toEqual({hosts: 0, body: false});
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [{name: 'phone', width: 390, height: 844}, {name: 'tablet', width: 820, height: 1180}]) {
  test(`keeps the audio plate and speed menu inside the ${viewport.name} viewport`, async({page, runtimeErrors}) => {
    await page.setViewportSize(viewport);
    const plate = await mount(page);
    await page.getByTestId('chat-audio-rate').click();
    for(const box of [await plate.boundingBox(), await page.getByTestId('playback-speed-menu').boundingBox()]) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    }
    await page.evaluate(() => window.__chatAudioVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
  });
}
