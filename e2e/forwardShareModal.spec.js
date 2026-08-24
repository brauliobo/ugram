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
