import {expect, test} from '@playwright/test';

async function mount(page, options) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async({modulePath, options}) => {
    const {mountMediaEditorE2E} = await import(modulePath);
    mountMediaEditorE2E().open(options);
  }, {modulePath: '/src/components/mediaEditor/mediaEditorE2eHarness.js', options});
  await expect(page.locator('.media-editor__overlay')).toBeVisible();
}

test('opens the production editor through the responsive RTL Vapor root and cleans repeated mounts', async({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await mount(page, {rtl: true});
  const chrome = page.locator('.media-editor__chrome');
  await expect(chrome).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('.media-editor__chrome')).toHaveAttribute('data-layout', 'phone');
  await page.getByRole('tab', {name: 'Crop'}).click();
  await expect(page.getByRole('tabpanel')).toHaveAttribute('id', 'media-editor-panel-crop');
  await page.keyboard.press('Control+z');

  await page.evaluate(() => window.__mediaEditorE2E.open({rtl: false}));
  await expect(page.locator('.media-editor__overlay')).toHaveCount(1);
  await expect(page.locator('.media-editor__chrome')).toHaveAttribute('dir', 'ltr');
});

for(const resultKind of ['image', 'video', 'gif']) {
  test(`finalizes the ${resultKind} path and unmounts the root`, async({page}) => {
    await mount(page, {resultKind});
    await page.getByRole('button', {name: 'Done'}).click();
    await expect(page.locator('.media-editor__overlay')).toHaveCount(0);
    const calls = await page.evaluate(() => window.__mediaEditorE2E.calls);
    const isVideo = resultKind !== 'image';
    expect(calls).toContain(`finish:${isVideo}`);
    expect(calls).toContain(`close:${isVideo}`);
  });
}
