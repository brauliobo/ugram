import {expect, test} from './fixtures';

async function mountShell(page, width, height = 900) {
  await page.setViewportSize({width, height});
  await page.goto('/?vueSmoke=1&shellSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await expect(page.getByTestId('shell-frame')).toBeVisible({timeout: 20_000});
}

async function mountLegacyShell(page, width, height = 900) {
  await page.setViewportSize({width, height});
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async() => {
    const {mountShellE2eHarness} = await import('/src/components/shellE2eHarness.js');
    mountShellE2eHarness({legacyMarkup: true});
  });
  await expect(page.getByTestId('shell-frame')).toBeVisible({timeout: 20_000});
}

async function waitForScreen(page, screen) {
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.ugramShellScreen)).toBe(screen);
}

async function rect(page, testId) {
  return page.getByTestId(testId).evaluate((node) => {
    const bounds = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return {
      bottom: bounds.bottom,
      height: bounds.height,
      left: bounds.left,
      radius: Number.parseFloat(style.borderTopLeftRadius),
      right: bounds.right,
      top: bounds.top,
      width: bounds.width
    };
  });
}

test('uses equal macOS pane gutters, radii, and connected chat chrome', async({page, runtimeErrors}) => {
  await mountShell(page, 1440);
  await waitForScreen(page, 'desktop');
  const [folders, list, detail, topbar, plates, composer, bottomBar] = await Promise.all([
    rect(page, 'folders-pane'),
    rect(page, 'list-pane'),
    rect(page, 'detail-pane'),
    rect(page, 'detail-topbar'),
    rect(page, 'detail-plates'),
    rect(page, 'detail-composer'),
    rect(page, 'bottom-bar')
  ]);

  expect(folders.left).toBeCloseTo(8, 0);
  expect(folders.top).toBeCloseTo(8, 0);
  expect(900 - folders.bottom).toBeCloseTo(8, 0);
  expect(folders.width).toBeCloseTo(72, 0);
  expect(list.left - folders.right).toBeCloseTo(8, 0);
  expect(detail.left - list.right).toBeCloseTo(8, 0);
  expect(list.left).toBeGreaterThanOrEqual(folders.right);
  expect(list.right).toBeLessThanOrEqual(detail.left);
  expect(detail.left).toBeGreaterThanOrEqual(0);
  expect(detail.right).toBeLessThanOrEqual(1440);
  expect([folders.radius, list.radius, detail.radius]).toEqual([16, 16, 16]);
  expect(topbar.left - detail.left).toBeCloseTo(8, 0);
  expect(detail.right - topbar.right).toBeCloseTo(8, 0);
  expect(topbar.height).toBeCloseTo(50, 0);
  expect(plates.top).toBeCloseTo(topbar.bottom, 0);
  expect(detail.right - composer.right).toBeCloseTo(8, 0);
  expect(composer.left - detail.left).toBeCloseTo(8, 0);
  expect(bottomBar.height).toBeCloseTo(50, 0);

  const folderDensity = await page.evaluate(() => [...document.querySelectorAll('.folders-sidebar__folder-item')].map((node) => {
    const bounds = node.getBoundingClientRect();
    return {height: bounds.height, top: bounds.top};
  }));
  expect(folderDensity).toHaveLength(3);
  expect(folderDensity.map(({height}) => height)).toEqual([60, 60, 60]);
  expect(folderDensity.slice(1).map(({top}, index) => top - folderDensity[index].top)).toEqual([60, 60]);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);

  await page.evaluate(() => window.__shellE2E.setRightOpen(true));
  const [detailWithRight, right] = await Promise.all([rect(page, 'detail-pane'), rect(page, 'right-pane')]);
  expect(right.left - detailWithRight.right).toBeCloseTo(8, 0);
  expect(1440 - right.right).toBeCloseTo(8, 0);
  expect(right.radius).toBe(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
  expect(runtimeErrors).toEqual([]);
});

test('switches from docked desktop to a non-shifting tablet drawer at 925px', async({page, runtimeErrors}) => {
  await mountShell(page, 926, 760);
  await waitForScreen(page, 'desktop');
  const dockedFolders = await rect(page, 'folders-pane');
  const dockedList = await rect(page, 'list-pane');
  expect(dockedFolders.width).toBeCloseTo(72, 0);
  expect(dockedList.left - dockedFolders.right).toBeCloseTo(8, 0);
  expect(dockedList.right).toBeLessThanOrEqual(926);

  await page.setViewportSize({width: 925, height: 760});
  await waitForScreen(page, 'tablet');
  await expect(page.getByTestId('folders-pane')).toBeHidden();
  const before = await rect(page, 'detail-pane');
  await page.evaluate(() => window.__shellE2E.setListOpen(true));
  const [after, drawer] = await Promise.all([rect(page, 'detail-pane'), rect(page, 'list-pane')]);
  expect(after).toEqual(before);
  expect(drawer.left).toBeCloseTo(8, 0);
  expect(drawer.top).toBeCloseTo(8, 0);
  expect(drawer.width).toBeCloseTo(360, 0);
  expect(drawer.radius).toBe(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(925);
  expect(runtimeErrors).toEqual([]);
});

test('uses a zero-inset single pane at the 600px mobile boundary', async({page, runtimeErrors}) => {
  await mountShell(page, 600, 760);
  await waitForScreen(page, 'mobile');
  for(const width of [600, 599]) {
    await page.setViewportSize({width, height: 760});
    await waitForScreen(page, 'mobile');
    const detail = await rect(page, 'detail-pane');
    expect(detail).toMatchObject({left: 0, radius: 0, width});
    expect(detail.top).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  expect(runtimeErrors).toEqual([]);
});

test('keeps resize limits, trailing search action, and badge glyphs centered', async({page, runtimeErrors}) => {
  await mountShell(page, 1440);
  await waitForScreen(page, 'desktop');

  for(const width of [300, 480]) {
    await page.evaluate(async(nextWidth) => {
      const {setUserPreferredLeft} = await import('/src/helpers/updateColumnWidths.js');
      setUserPreferredLeft(nextWidth);
    }, width);
    await expect.poll(async() => (await rect(page, 'list-pane')).width).toBeCloseTo(width, 0);
    const [folders, list, detail] = await Promise.all([
      rect(page, 'folders-pane'),
      rect(page, 'list-pane'),
      rect(page, 'detail-pane')
    ]);
    expect(list.left - folders.right).toBeCloseTo(8, 0);
    expect(detail.left - list.right).toBeCloseTo(8, 0);
  }

  const alignment = await page.evaluate(() => {
    const center = (testId) => {
      const bounds = document.querySelector(`[data-testid="${testId}"]`).getBoundingClientRect();
      return {x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2};
    };
    const delta = (outer, inner) => ({
      x: Math.abs(outer.x - inner.x),
      y: Math.abs(outer.y - inner.y)
    });
    const style = (testId) => getComputedStyle(document.querySelector(`[data-testid="${testId}"]`));
    return {
      mention: delta(center('mention-badge'), center('mention-label')),
      numeric: delta(center('numeric-badge'), center('numeric-label')),
      searchAction: delta(center('search-trailing-action'), center('search-trailing-avatar')),
      searchCentersY: Math.abs(center('list-search').y - center('search-trailing-action').y),
      searchHeight: Number.parseFloat(style('list-search').getPropertyValue('--height')),
      trailingDisplay: style('search-trailing-action').display
    };
  });
  expect(alignment.searchHeight).toBe(36);
  expect(alignment.trailingDisplay).toBe('flex');
  expect(alignment.searchCentersY).toBeLessThanOrEqual(.5);
  expect(alignment.searchAction.x).toBeLessThanOrEqual(.5);
  expect(alignment.searchAction.y).toBeLessThanOrEqual(.5);
  expect(alignment.numeric.x).toBeLessThanOrEqual(.5);
  expect(alignment.numeric.y).toBeLessThanOrEqual(.5);
  expect(alignment.mention.x).toBeLessThanOrEqual(.5);
  expect(alignment.mention.y).toBeLessThanOrEqual(1);
  expect(runtimeErrors).toEqual([]);
});

test('keeps the production shell geometry when marker classes are absent', async({page, runtimeErrors}) => {
  await mountLegacyShell(page, 1440);
  await waitForScreen(page, 'desktop');
  const [folders, list, detail] = await Promise.all([
    rect(page, 'folders-pane'),
    rect(page, 'list-pane'),
    rect(page, 'detail-pane')
  ]);
  expect(folders.left).toBeCloseTo(8, 0);
  expect(folders.top).toBeCloseTo(8, 0);
  expect(900 - folders.bottom).toBeCloseTo(8, 0);
  expect(folders.width).toBeCloseTo(72, 0);
  expect(list.left - folders.right).toBeCloseTo(8, 0);
  expect(detail.left - list.right).toBeCloseTo(8, 0);
  expect([folders.radius, list.radius, detail.radius]).toEqual([16, 16, 16]);

  const folderDensity = await page.evaluate(() => [...document.querySelectorAll('.folders-sidebar__folder-item')].map((node) => node.getBoundingClientRect().height));
  expect(folderDensity).toEqual([60, 60, 60]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  expect(runtimeErrors).toEqual([]);
});
