import {expect, test} from '@playwright/test';

const url = '/?vueSmoke=1&composerSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

test.beforeEach(async({page}) => {
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await expect(page.getByTestId('chat-composer-row')).toBeVisible();
});

test('switches between voice and send without auth or hardware', async({page}) => {
  const input = page.getByTestId('chat-composer-input');
  const send = page.getByTestId('chat-composer-send');
  const status = page.getByTestId('chat-composer-status');

  await expect(send).toHaveAttribute('data-mode', 'record');
  await expect(send).toHaveAccessibleName('Voice Message');
  await send.click();
  await expect(status).toHaveText('record');

  await input.fill('Native Vue composer');
  await expect(send).toHaveAttribute('data-mode', 'send');
  await expect(send).toHaveAccessibleName('Send Message');
  await send.click();
  await expect(status).toHaveText('sent:Native Vue composer');
});

test('exposes loading, disabled and keyboard states', async({page}) => {
  const attach = page.getByTestId('chat-composer-attach');
  const emoji = page.getByTestId('chat-composer-emoji');
  const send = page.getByTestId('chat-composer-send');
  const status = page.getByTestId('chat-composer-status');

  await attach.click();
  await expect(attach).toHaveAttribute('aria-busy', 'true');
  await expect(attach).toHaveAccessibleName('Cancel attachment loading');
  await attach.focus();
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('attachment-cancelled');
  await expect(attach).toHaveAttribute('aria-busy', 'false');

  await emoji.focus();
  await page.keyboard.press('Enter');
  await expect(emoji).toHaveAttribute('aria-expanded', 'true');
  await expect(status).toHaveText('emoji-open');

  await page.evaluate(() => window.__chatComposerSmoke.setDisabled({emoji: true, send: true}));
  await expect(emoji).toBeDisabled();
  await expect(send).toBeDisabled();
  await expect(emoji).toHaveAttribute('aria-disabled', 'true');
  await expect(send).toHaveAttribute('aria-disabled', 'true');
});

test('owns AI editor and selected message effects in the Vue lifecycle', async({page}) => {
  const input = page.getByTestId('chat-composer-input');
  const effect = page.getByTestId('chat-composer-selected-effect');

  await page.evaluate(() => window.__chatComposerSmoke.setInputHeight(80));
  await input.fill('Rewrite this');
  const aiEditor = page.getByTestId('chat-composer-ai-editor');
  await expect(aiEditor).toBeVisible();
  await aiEditor.click();
  await expect(page.getByTestId('chat-composer-status')).toHaveText('ai-editor-opened');

  await page.evaluate(() => window.__chatComposerSmoke.setEffect('effect-1'));
  await expect(effect).toHaveClass(/is-visible/);
  await expect(page.getByTestId('chat-composer-selected-effect-content')).toHaveText('effect-1');
  await page.evaluate(() => window.__chatComposerSmoke.setEffect());
  await expect(effect).not.toHaveClass(/is-visible/);
  await expect.poll(() => page.evaluate(() => window.__chatComposerSmoke.getDisposedEffects())).toBe(1);
});

test('locks the AI editor button until async activation settles', async({page}) => {
  const input = page.getByTestId('chat-composer-input');
  await page.evaluate(() => {
    window.__chatComposerSmoke.setInputHeight(80);
    window.__chatComposerSmoke.deferAiEditor();
  });
  await input.fill('Rewrite this');
  const aiEditor = page.getByTestId('chat-composer-ai-editor');
  await expect(aiEditor).toBeVisible();

  await aiEditor.evaluate((button) => {
    button.click();
    button.click();
  });
  await expect.poll(() => page.evaluate(() => window.__chatComposerSmoke.getAiEditorActivations())).toBe(1);
  await expect(aiEditor).toBeDisabled();
  await expect(aiEditor).toHaveAttribute('aria-disabled', 'true');

  await page.evaluate(() => window.__chatComposerSmoke.resolveAiEditor());
  await expect(aiEditor).toBeEnabled();
  await expect(aiEditor).toHaveAttribute('aria-disabled', 'false');

  await page.evaluate(() => window.__chatComposerSmoke.deferAiEditor());
  await aiEditor.click();
  await expect(aiEditor).toBeDisabled();
  await page.evaluate(() => window.__chatComposerSmoke.rejectAiEditor());
  await expect(aiEditor).toBeEnabled();
  await expect(aiEditor).toHaveAttribute('aria-disabled', 'false');
});

test('ignores a deferred selected effect after the effect changes', async({page}) => {
  const effect = page.getByTestId('chat-composer-selected-effect');
  await page.evaluate(() => {
    window.__chatComposerSmoke.deferEffect('old-effect');
    window.__chatComposerSmoke.setEffect('old-effect');
  });
  await expect.poll(() => page.evaluate(() =>
    window.__chatComposerSmoke.hasEffectRender('old-effect'))).toBe(true);

  await page.evaluate(() => window.__chatComposerSmoke.setEffect('new-effect'));
  await expect(page.getByTestId('chat-composer-selected-effect-content')).toHaveText('new-effect');
  await page.evaluate(() => window.__chatComposerSmoke.resolveEffect('old-effect'));

  await expect.poll(() => page.evaluate(() =>
    window.__chatComposerSmoke.getDisposedEffects('old-effect'))).toBe(1);
  await expect(effect.getByTestId('chat-composer-selected-effect-content')).toHaveText('new-effect');
  expect(await page.evaluate(() => window.__chatComposerSmoke.getDisposedEffects('new-effect'))).toBe(0);
});

test('invalidates selected-effect ownership between render and nextTick', async({page}) => {
  const effect = page.getByTestId('chat-composer-selected-effect');
  await page.evaluate(() => {
    window.__chatComposerSmoke.deferEffect('pre-tick-effect');
    window.__chatComposerSmoke.setEffect('pre-tick-effect');
  });
  await expect.poll(() => page.evaluate(() =>
    window.__chatComposerSmoke.hasEffectRender('pre-tick-effect'))).toBe(true);

  await page.evaluate(() =>
    window.__chatComposerSmoke.resolveEffectThenChange('pre-tick-effect', 'post-tick-effect'));

  await expect(effect.getByTestId('chat-composer-selected-effect-content')).toHaveText('post-tick-effect');
  await expect.poll(() => page.evaluate(() =>
    window.__chatComposerSmoke.getDisposedEffects('pre-tick-effect'))).toBe(1);
  expect(await page.evaluate(() => window.__chatComposerSmoke.getDisposedEffects('post-tick-effect'))).toBe(0);
});

test('disposes a deferred selected effect that completes after unmount', async({page}) => {
  await page.evaluate(() => {
    window.__chatComposerSmoke.deferEffect('unmounted-effect');
    window.__chatComposerSmoke.setEffect('unmounted-effect');
  });
  await expect.poll(() => page.evaluate(() =>
    window.__chatComposerSmoke.hasEffectRender('unmounted-effect'))).toBe(true);

  await page.evaluate(() => {
    window.__chatComposerSmoke.unmountControls();
    window.__chatComposerSmoke.resolveEffect('unmounted-effect');
  });

  await expect(page.getByTestId('chat-composer-row')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() =>
    window.__chatComposerSmoke.getDisposedEffects('unmounted-effect'))).toBe(1);
  await expect(page.getByTestId('chat-composer-selected-effect-content')).toHaveCount(0);
});

test('updates responsive dropdown placement from the Vue viewport owner', async({page}) => {
  const target = page.getByTestId('chat-composer-responsive-target');

  await page.setViewportSize({width: 390, height: 560});
  await expect(target).toHaveClass(/is-under/);
  await page.setViewportSize({width: 820, height: 700});
  await expect(target).not.toHaveClass(/is-under/);
});

for(const viewport of [
  {width: 390, height: 844},
  {width: 820, height: 1180}
]) {
  test(`keeps bounded logical geometry at ${viewport.width}x${viewport.height}`, async({page}) => {
    await page.setViewportSize(viewport);
    const row = page.getByTestId('chat-composer-row');
    const attach = page.getByTestId('chat-composer-attach');
    const send = page.getByTestId('chat-composer-send');
    const input = page.getByTestId('chat-composer-input');
    const [rowBox, attachBox, sendBox, inputBox] = await Promise.all([
      row.boundingBox(),
      attach.boundingBox(),
      send.boundingBox(),
      input.boundingBox()
    ]);

    expect(rowBox.x).toBeGreaterThanOrEqual(0);
    expect(rowBox.x + rowBox.width).toBeLessThanOrEqual(viewport.width);
    expect(inputBox.width).toBeGreaterThan(80);
    expect(attachBox.x).toBeLessThan(sendBox.x);
    if(viewport.width === 390) {
      expect(attachBox.width).toBeGreaterThanOrEqual(44);
      expect(sendBox.height).toBeGreaterThanOrEqual(44);
    }

    await page.evaluate(() => window.__chatComposerSmoke.setDirection('rtl'));
    const [rtlAttachBox, rtlSendBox] = await Promise.all([attach.boundingBox(), send.boundingBox()]);
    expect(rtlAttachBox.x).toBeGreaterThan(rtlSendBox.x);
    expect(rtlAttachBox.x + rtlAttachBox.width).toBeLessThanOrEqual(viewport.width);
  });
}
