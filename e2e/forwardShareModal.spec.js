import {expect, test} from './fixtures';

const url = '/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

async function mount(page, options = {}) {
    await page.goto(url, {waitUntil: 'domcontentloaded'});
    await page.evaluate(async(options) => {
        const {mountForwardShareModalE2E} = await import('/src/components/popups/forwardE2eHarness.js');
        mountForwardShareModalE2E(options);
    }, options);
    await expect(page.getByTestId('forward-share-e2e')).toBeVisible({timeout: 20_000});
}

test('drills into forum topics and waits for explicit Send before closing', async({page, runtimeErrors}) => {
    await mount(page);
    const modal = page.getByRole('dialog', {name: 'Share to'});
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId('forward-share-search')).toBeVisible();
    await page.getByTestId('forward-recipient--100100').click();
    await expect(page.getByTestId('forward-topic-list')).toBeVisible();
    await expect(page.getByTestId('forward-topic-101')).toBeVisible();
    await expect(page.getByTestId('forward-topic-202')).toBeVisible();
    await page.getByTestId('forward-topic-202').click();
    await expect(page.getByTestId('forward-topic-202')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('forward-topics-back').click();
    const forum = page.getByTestId('forward-recipient--100100');
    await expect(forum).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('forward-recipient--100200').click();
    const ordinary = page.getByTestId('forward-recipient--100200');
    await expect(ordinary).toHaveAttribute('aria-pressed', 'true');
    const mark = ordinary.getByTestId('forward-share-selection-mark');
    const avatar = page.getByTestId('forward-recipient-avatar--100200');
    const [markBox, avatarBox] = await Promise.all([mark.boundingBox(), avatar.boundingBox()]);
    expect(markBox.x + markBox.width / 2).toBeGreaterThan(avatarBox.x + avatarBox.width / 2);
    expect(markBox.y + markBox.height / 2).toBeGreaterThan(avatarBox.y + avatarBox.height / 2);
    expect(await page.evaluate(() => window.__forwardShareE2E.getState())).toMatchObject({
        closeCount: 0,
        sentPayloads: []
    });
    await expect(modal).toBeVisible();
    await page.getByTestId('forward-share-send').click();
    await expect(modal).toHaveCount(0);
    expect(await page.evaluate(() => window.__forwardShareE2E.getState())).toMatchObject({
        closeCount: 1,
        sentPayloads: [[
            {key: '-100100_202', peerId: -100100, threadId: 202},
            {key: '-100200', peerId: -100200}
        ]]
    });
    expect(runtimeErrors).toEqual([]);
});

test('selects a forum directly when noTopics disables drilldown', async({page, runtimeErrors}) => {
    await mount(page, {noTopics: true});
    const forum = page.getByTestId('forward-recipient--100100');
    await forum.click();
    await expect(page.getByTestId('forward-topic-list')).toHaveCount(0);
    await expect(forum).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => window.__forwardShareE2E.getState())).toMatchObject({
        closeCount: 0,
        controller: {
            selected: [{key: '-100100', peerId: -100100}],
            view: 'recipients'
        },
        sentPayloads: []
    });
    expect(runtimeErrors).toEqual([]);
});

test('composes a caption, sends explicitly, cancels, and copies a share link', async({page, runtimeErrors}) => {
    await mount(page, {canCopyLink: true});
    await expect(page.getByTestId('forward-share-copy-link')).toBeVisible();
    await page.getByTestId('forward-share-copy-link').click();
    await expect(page.getByRole('dialog', {name: 'Share to'})).toHaveCount(0);
    expect(await page.evaluate(() => window.__forwardShareE2E.getState())).toMatchObject({copyCount: 1});

    await mount(page, {canCopyLink: true});
    await page.getByTestId('forward-recipient--100200').click();
    await expect(page.getByTestId('forward-share-copy-link')).toHaveCount(0);
    await page.getByTestId('forward-share-caption').fill('Release notes');
    expect(await page.evaluate(() => window.__forwardShareE2E.getState())).toMatchObject({
        closeCount: 0,
        sentPayloads: []
    });
    await page.getByTestId('forward-share-send').click();
    expect(await page.evaluate(() => window.__forwardShareE2E.getState())).toMatchObject({
        closeCount: 1,
        sentCaptions: ['Release notes'],
        sentPayloads: [[{key: '-100200', peerId: -100200}]]
    });

    await mount(page);
    await page.getByTestId('forward-share-close').click();
    expect(await page.evaluate(() => window.__forwardShareE2E.getState())).toMatchObject({cancelCount: 1});
    expect(runtimeErrors).toEqual([]);
});

test('mounts the connected production picker and never sends on keyboard selection', async({page}) => {
    await page.goto(url, {waitUntil: 'domcontentloaded'});
    await page.evaluate(async() => {
        const {showForwardShareModalE2E} = await import('/src/components/popups/forwardE2eHarness.js');
        await showForwardShareModalE2E();
    });
    const modal = page.locator('.popup-forward.active');
    await expect(modal).toBeVisible({timeout: 20_000});
    await expect(modal.locator('.selector-search .selector-user')).toHaveCount(0);
    const search = modal.getByTestId('forward-share-search');
    const folders = modal.getByTestId('forward-share-folder-filters');
    await expect(folders).toBeAttached();
    expect(await search.evaluate((element, folder) => !!(element.compareDocumentPosition(folder) & Node.DOCUMENT_POSITION_FOLLOWING), await folders.elementHandle())).toBe(true);
    const grid = modal.locator('.recipient-grid .chatlist');
    expect((await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns)).split(' ')).toHaveLength(4);
    const recipient = modal.locator('.selector-recipient-grid-card').first();
    await expect(recipient).toBeVisible();
    await recipient.focus();
    await page.keyboard.press('Enter');
    await expect(recipient).toHaveAttribute('aria-pressed', 'true');
    const [badgeBox, avatarBox] = await Promise.all([
        recipient.locator('.selector-recipient-grid-selection').boundingBox(),
        recipient.locator('.selector-recipient-grid-avatar').boundingBox()
    ]);
    expect(badgeBox.x + badgeBox.width / 2).toBeGreaterThan(avatarBox.x + avatarBox.width / 2);
    expect(badgeBox.y + badgeBox.height / 2).toBeGreaterThan(avatarBox.y + avatarBox.height / 2);
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('button', {name: 'Close'})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
});

test('mounts the native Vapor picker with explicit multi-select and stable focus', async({page, runtimeErrors}) => {
    await page.goto(url, {waitUntil: 'domcontentloaded'});
    await page.evaluate(async() => {
        const {showNativeForwardShareModalE2E} = await import('/src/components/popups/forwardE2eHarness.js');
        await showNativeForwardShareModalE2E();
    });
    const modal = page.getByTestId('native-forward-share-e2e');
    await expect(modal).toBeVisible({timeout: 20_000});
    await expect(modal.getByTestId('forward-share-search')).toBeVisible();
    const grid = modal.getByTestId('forward-share-recipient-list');
    await expect(grid).toBeVisible();
    expect((await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns)).split(' ')).toHaveLength(4);
    expect(await modal.locator('.popup-body').evaluate((element) => getComputedStyle(element).overflow)).toBe('hidden');
    expect(await grid.evaluate((element) => getComputedStyle(element).overflowY)).toBe('auto');
    const recipient = grid.getByRole('option').first();
    await recipient.click();
    await expect(recipient).toHaveAttribute('aria-selected', 'true');
    const [checkmarkBox, avatarBox] = await Promise.all([
        recipient.locator('.popup-forward-selection').boundingBox(),
        recipient.locator('.session-avatar').boundingBox()
    ]);
    expect(checkmarkBox.x + checkmarkBox.width / 2).toBeGreaterThan(avatarBox.x + avatarBox.width / 2);
    expect(checkmarkBox.y + checkmarkBox.height / 2).toBeGreaterThan(avatarBox.y + avatarBox.height / 2);
    expect(await page.evaluate(() => document.activeElement?.matches('.popup-forward-recipient'))).toBe(true);
    expect(await page.evaluate(() => window.__nativeForwardShareE2E.getState())).toMatchObject({
        closeCount: 0,
        sentPayloads: []
    });
    const send = modal.getByRole('button', {name: 'Send'});
    await expect(send).toBeEnabled();
    await send.click();
    await expect(modal).toHaveCount(0);
    expect(await page.evaluate(() => window.__nativeForwardShareE2E.getState())).toMatchObject({
        closeCount: 1,
        sentPayloads: [[{peerId: expect.anything(), key: expect.any(String)}]]
    });
    expect(runtimeErrors).toEqual([]);
});

for(const viewport of [
    {name: 'phone', width: 390, height: 844},
    {name: 'tablet', width: 820, height: 1180}
]) {
    test(`keeps the production picker responsive on ${viewport.name}`, async({page}) => {
        await page.setViewportSize({width: viewport.width, height: viewport.height});
        await page.goto(url, {waitUntil: 'domcontentloaded'});
        await page.evaluate(async() => {
            const {showForwardShareModalE2E} = await import('/src/components/popups/forwardE2eHarness.js');
            await showForwardShareModalE2E();
        });
        const modal = page.locator('.popup-forward.active');
        await expect(modal).toBeVisible({timeout: 20_000});
        const box = await modal.locator('.popup-container').boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
        const columns = await modal.locator('.recipient-grid .chatlist').evaluate((element) => getComputedStyle(element).gridTemplateColumns);
        expect(columns.split(' ')).toHaveLength(4);
        await modal.getByRole('button', {name: 'Close'}).click();
        await expect(modal).toHaveCount(0);
    });
}
