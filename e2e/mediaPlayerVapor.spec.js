import {expect, test} from './fixtures';

async function mount(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountMediaPlayerE2E} = await import(modulePath);
    await mountMediaPlayerE2E();
  }, '/src/lib/mediaPlayer/mediaPlayerE2eHarness.js');
}

test('runs the complete media-player control graph in pure Vapor', async({page, runtimeErrors}) => {
  await mount(page);

  const rate = page.getByTestId('video-playback-rate');
  await expect(rate).toHaveAttribute('aria-haspopup', 'menu');
  await rate.click();
  await expect(page.getByTestId('playback-speed-menu')).toBeVisible();
  await page.getByTestId('playback-speed-slider').fill('2.5');
  await expect.poll(() => page.evaluate(() => window.__mediaPlayerVaporE2E.getState().playbackRate)).toBe(2.5);
  await page.getByTestId('playback-speed-option-1.7').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('playback-speed-option-2')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('playback-speed-menu')).toHaveCount(0);
  await expect(rate).toBeFocused();

  const quality = page.getByTestId('video-quality');
  await expect(quality).toBeVisible();
  await quality.click();
  await expect(page.getByTestId('quality-auto')).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByTestId('quality-720')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__mediaPlayerVaporE2E.getState().qualityLevel)).toBe(2);
  await quality.click();
  await page.keyboard.press('Escape');
  await expect(quality).toBeFocused();

  const video = page.getByTestId('speed-drag-video');
  await video.hover({position: {x: 120, y: 120}});
  await page.mouse.down();
  await page.waitForTimeout(220);
  await expect(page.getByTestId('speed-drag-value')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__mediaPlayerVaporE2E.getState().changingSpeed)).toBe(true);
  await page.mouse.move(420, 120);
  await page.mouse.up();
  await expect(page.getByTestId('speed-drag-value')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__mediaPlayerVaporE2E.getState())).toMatchObject({
    playbackRate: 2.5,
    changingSpeed: false
  });

  const preview = page.getByTestId('media-preview');
  await expect(preview).toHaveAttribute('width', '160');
  await expect(preview).toHaveCSS('width', '240px');
  await expect(preview).toHaveCSS('height', '135px');
  const firstPixel = await preview.evaluate((canvas) => [...canvas.getContext('2d').getImageData(1, 1, 1, 1).data]);
  await page.evaluate(() => window.__mediaPlayerVaporE2E.setPreviewTime(15));
  await expect.poll(() => preview.evaluate((canvas) => [...canvas.getContext('2d').getImageData(1, 1, 1, 1).data])).not.toEqual(firstPixel);
  expect(runtimeErrors).toEqual([]);
});

test('cleans teleports, listeners, and hosts across repeated mounts', async({page, runtimeErrors}) => {
  await mount(page);
  await page.getByTestId('video-playback-rate').click();
  await expect(page.getByTestId('playback-speed-menu')).toHaveCount(1);

  for(let generation = 2; generation <= 4; generation++) {
    await page.evaluate(() => window.__mediaPlayerVaporE2E.cycle());
    await expect(page.getByTestId('video-playback-rate')).toHaveCount(1);
    await expect(page.getByTestId('video-quality')).toHaveCount(1);
    await expect(page.getByTestId('media-preview')).toHaveCount(1);
    await expect(page.getByTestId('playback-speed-menu')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__mediaPlayerVaporE2E.getState().generation)).toBe(generation);
  }

  await page.evaluate(() => window.__mediaPlayerVaporE2E.destroy());
  await expect(page.locator('.media-player-e2e-host')).toHaveCount(0);
  await expect(page.getByTestId('video-playback-rate')).toHaveCount(0);
  await expect(page.getByTestId('playback-speed-menu')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
