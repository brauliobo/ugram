import {expect, test} from './fixtures';

async function mount(page, width, height = 900) {
  await page.setViewportSize({width, height});
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async() => {
    const {mountMessageGeometryE2E} = await import('/src/components/chat/messageGeometryE2eHarness.js');
    mountMessageGeometryE2E();
  });
  await expect(page.getByTestId('message-geometry-e2e')).toBeVisible({timeout: 20_000});
}

async function rect(page, testId, child = '.bubble-content-wrapper') {
  return page.getByTestId(testId).locator(child).evaluate((node) => {
    const bounds = node.getBoundingClientRect();
    return {left: bounds.left, right: bounds.right, width: bounds.width};
  });
}

async function geometry(page) {
  return page.evaluate(() => {
    const harness = document.querySelector('[data-testid="message-geometry-e2e"]');
    const root = getComputedStyle(harness);
    const lane = harness.querySelector('[data-testid="message-lane"]').getBoundingClientRect();
    return {
      bubbleMax: Number.parseFloat(root.getPropertyValue('--message-bubble-max-width')),
      captionMin: Number.parseFloat(root.getPropertyValue('--message-caption-min-width')),
      lane: {left: lane.left, right: lane.right, width: lane.width},
      laneVariable: Number.parseFloat(root.getPropertyValue('--message-lane-width')),
      mediaMax: Number.parseFloat(root.getPropertyValue('--message-media-max-width')),
      screen: harness.dataset.messageGeometryScreen
    };
  });
}

for(const [width, screen] of [[1440, 'desktop'], [768, 'tablet'], [390, 'mobile']]) {
  test(`lays out native message geometry at ${width}px`, async({page, runtimeErrors}) => {
    await mount(page, width);
    const policy = await geometry(page);
    const [incoming, outgoing, bare, captioned, forwarded, replied, service, attachment] = await Promise.all([
      rect(page, 'incoming-long'),
      rect(page, 'outgoing-long'),
      rect(page, 'portrait-bare'),
      rect(page, 'portrait-captioned'),
      rect(page, 'forwarded-media'),
      rect(page, 'replied-media'),
      rect(page, 'service-message'),
      rect(page, 'portrait-captioned', '[data-testid="message-attachment"]')
    ]);

    expect(policy.screen).toBe(screen);
    expect(policy.lane.width).toBeCloseTo(policy.laneVariable, 0);
    expect(incoming.left).toBeCloseTo(policy.lane.left + 46, 0);
    expect(outgoing.right).toBeCloseTo(policy.lane.right, 0);
    expect(Math.abs(service.left + service.width / 2 - (policy.lane.left + policy.lane.width / 2))).toBeLessThanOrEqual(24);
    expect(incoming.width).toBeLessThanOrEqual(policy.bubbleMax + 1);
    expect(outgoing.width).toBeLessThanOrEqual(policy.bubbleMax + 1);
    expect(bare.width).toBeCloseTo(180, 0);
    expect(captioned.width).toBeGreaterThan(bare.width);
    expect(captioned.width).toBeGreaterThanOrEqual(Math.min(policy.captionMin, policy.lane.width) - 1);
    expect(forwarded.width).toBeGreaterThan(bare.width);
    expect(replied.width).toBeGreaterThan(bare.width);
    expect(attachment.width).toBeCloseTo(180, 0);
    const companions = await page.evaluate(() => {
      const bounds = (testId) => {
        const value = document.querySelector(`[data-testid="${testId}"]`).getBoundingClientRect();
        return {left: value.left, right: value.right};
      };
      return {
        avatar: bounds('incoming-avatar'),
        incoming: bounds('incoming-long'),
        outgoing: bounds('outgoing-long'),
        reactions: bounds('message-reactions'),
        share: bounds('outgoing-share')
      };
    });
    expect(companions.avatar.left).toBeGreaterThanOrEqual(policy.lane.left - 1);
    expect(companions.avatar.right).toBeLessThanOrEqual(incoming.left + 1);
    expect(companions.share.left).toBeGreaterThanOrEqual(companions.outgoing.left - 48);
    expect(companions.share.right).toBeLessThanOrEqual(policy.lane.right + 48);
    expect(companions.reactions.left).toBeGreaterThanOrEqual(incoming.left - 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(runtimeErrors).toEqual([]);
  });
}

test('recomputes geometry at every responsive boundary', async({page, runtimeErrors}) => {
  await mount(page, 926, 760);
  const snapshots = [];
  for(const width of [926, 925, 601, 600]) {
    await page.setViewportSize({width, height: 760});
    await page.evaluate(() => window.__messageGeometryE2E.refresh());
    await expect.poll(() => page.getByTestId('message-geometry-e2e').getAttribute('data-message-geometry-screen')).toBe(width > 925 ? 'desktop' : width > 600 ? 'tablet' : 'mobile');
    snapshots.push(await geometry(page));
  }
  expect(snapshots.map(({screen}) => screen)).toEqual(['desktop', 'tablet', 'tablet', 'mobile']);
  expect(new Set(snapshots.map(({laneVariable}) => laneVariable)).size).toBe(4);
  expect(snapshots.every(({lane, laneVariable}) => Math.abs(lane.width - laneVariable) <= 1)).toBe(true);
  expect(runtimeErrors).toEqual([]);
});

test('scales message text and geometry from one setting', async({page, runtimeErrors}) => {
  await mount(page, 1440);
  const before = await geometry(page);
  await page.evaluate(() => window.__messageGeometryE2E.setMessageTextSize(20));
  const after = await geometry(page);
  const fontSize = await page.getByTestId('incoming-long').locator('.message').evaluate((node) => getComputedStyle(node).fontSize);
  expect(fontSize).toBe('20px');
  expect(after.bubbleMax).toBe(Math.round(before.bubbleMax * 1.25));
  expect(after.mediaMax).toBe(Math.round(before.mediaMax * 1.25));
  expect(after.captionMin).toBe(Math.round(before.captionMin * 1.25));
  expect(runtimeErrors).toEqual([]);
});
