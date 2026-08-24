import {expect, test} from './fixtures';

test('mounts the Vue microphone meter and reacquires safely without microphone permissions', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountMicrophoneLevelMeterE2E} = await import(modulePath);
    mountMicrophoneLevelMeterE2E();
  }, '/src/vue/call/microphoneLevelMeterE2eHarness.ts');

  const meter = page.getByTestId('microphone-level-meter');
  const fill = meter.locator('.microphone-level-meter__fill');
  await expect(meter).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__microphoneLevelMeterVueE2E.getState().requests)).toBe(1);

  await page.evaluate(() => (window as any).__microphoneLevelMeterVueE2E.setAmplitude(128));
  await expect.poll(() => fill.evaluate((element) => element.style.width)).toBe(`${128 / 255 * 100}%`);

  await page.evaluate(() => (window as any).__microphoneLevelMeterVueE2E.setDevice('mic-b'));
  await expect.poll(() => page.evaluate(() => (window as any).__microphoneLevelMeterVueE2E.getState())).toMatchObject({
    requests: 2,
    deviceIds: ['mic-a', 'mic-b'],
    stoppedTracks: 1,
    suspendedContexts: 1,
    active: true
  });

  await page.evaluate(() => (window as any).__microphoneLevelMeterVueE2E.setAmplitude(64));
  await expect.poll(() => fill.evaluate((element) => element.style.width)).toBe(`${64 / 255 * 100}%`);

  await page.evaluate(() => (window as any).__microphoneLevelMeterVueE2E.destroy());
  expect(await page.evaluate(() => (window as any).__microphoneLevelMeterVueE2E)).toBeUndefined();
  expect(runtimeErrors).toEqual([]);
});
