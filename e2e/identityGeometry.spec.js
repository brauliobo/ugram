import {expect, test} from './fixtures';

const URL = '/?vueSmoke=1&avatarSmoke=1&shellSmoke=1&identityGeometrySmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

async function mount(page, width, zoom = 1) {
  await page.setViewportSize({width, height: 900});
  await page.goto(URL, {waitUntil: 'domcontentloaded'});
  await expect(page.getByTestId('identity-geometry-host')).toBeVisible({timeout: 20_000});
  await page.evaluate((value) => {
    document.querySelector('[data-testid="identity-geometry-host"]').style.zoom = value;
  }, zoom);
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.getByTestId('identity-mention-glyph').evaluate((node) =>
    getComputedStyle(node).getPropertyValue('--identity-optical-inline'))).not.toBe('');
}

async function geometry(page) {
  return page.evaluate(() => {
    const node = (id) => document.querySelector(`[data-testid="${id}"]`);
    const rect = (id) => {
      const bounds = node(id).getBoundingClientRect();
      return {
        bottom: bounds.bottom,
        height: bounds.height,
        left: bounds.left,
        right: bounds.right,
        top: bounds.top,
        width: bounds.width,
        x: bounds.left + bounds.width / 2,
        y: bounds.top + bounds.height / 2
      };
    };
    const delta = (outerId, innerId) => {
      const outer = rect(outerId);
      const inner = rect(innerId);
      return {x: inner.x - outer.x, y: inner.y - outer.y};
    };
    const mentionStyle = getComputedStyle(node('identity-mention-glyph'));
    const mentionOffset = {
      x: Number.parseFloat(mentionStyle.getPropertyValue('--identity-optical-inline')),
      y: Number.parseFloat(mentionStyle.getPropertyValue('--identity-optical-block'))
    };
    const mentionBoxDelta = delta('identity-mention-badge', 'identity-mention-glyph');
    return {
      fallback: delta('identity-fallback-avatar', 'identity-initials'),
      photoAvatar: rect('identity-photo-avatar'),
      photo: rect('identity-photo'),
      photoFallbackDisplay: getComputedStyle(node('identity-photo-fallback')).display,
      mentionInk: {
        x: mentionBoxDelta.x - mentionOffset.x,
        y: mentionBoxDelta.y - mentionOffset.y
      },
      mentionOffset,
      chatBadge: delta('identity-chat-badge', 'identity-chat-badge-glyph'),
      topicBadge: delta('identity-topic-badge', 'identity-topic-badge-glyph'),
      search: delta('search-trailing-action', 'search-trailing-avatar')
    };
  });
}

for(const viewport of [
  {name: 'desktop', width: 1440},
  {name: 'tablet', width: 925},
  {name: 'mobile', width: 390}
]) {
  test(`keeps shared identities centered on ${viewport.name}`, async({page, runtimeErrors}) => {
    await mount(page, viewport.width);
    const result = await geometry(page);
    expect(Math.abs(result.fallback.x)).toBeLessThanOrEqual(.5);
    expect(Math.abs(result.fallback.y)).toBeLessThanOrEqual(.5);
    expect(result.photo.width).toBeCloseTo(result.photoAvatar.width, 1);
    expect(result.photo.height).toBeCloseTo(result.photoAvatar.height, 1);
    expect(result.photo.left).toBeCloseTo(result.photoAvatar.left, 1);
    expect(result.photo.top).toBeCloseTo(result.photoAvatar.top, 1);
    expect(result.photoFallbackDisplay).toBe('none');
    expect(Math.abs(result.mentionOffset.x) + Math.abs(result.mentionOffset.y)).toBeGreaterThan(0);
    expect(Math.abs(result.mentionInk.x)).toBeLessThanOrEqual(.5);
    expect(Math.abs(result.mentionInk.y)).toBeLessThanOrEqual(.5);
    for(const centered of [result.chatBadge, result.topicBadge, result.search]) {
      expect(Math.abs(centered.x)).toBeLessThanOrEqual(.5);
      expect(Math.abs(centered.y)).toBeLessThanOrEqual(.5);
    }
    expect(runtimeErrors).toEqual([]);
  });
}

test('preserves identity proportions and optical centering at 200% zoom', async({page, runtimeErrors}) => {
  await mount(page, 1440, 2);
  const result = await geometry(page);
  expect(result.photoAvatar.width).toBeCloseTo(144, 1);
  expect(result.photoAvatar.height).toBeCloseTo(144, 1);
  expect(result.photo.width).toBeCloseTo(result.photoAvatar.width, 1);
  expect(result.photo.height).toBeCloseTo(result.photoAvatar.height, 1);
  expect(Math.abs(result.mentionInk.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(result.mentionInk.y)).toBeLessThanOrEqual(1);
  expect(runtimeErrors).toEqual([]);
});
