import {expect, test} from './fixtures';

const url = '/?vueSmoke=1&folderReorderSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

async function openHarness(page) {
    await page.goto(url, {waitUntil: 'domcontentloaded'});
    await expect(page.getByTestId('folders-sidebar-list')).toBeVisible({timeout: 20_000});
    await page.evaluate(() => window.__folderReorderE2E.reset());
}

function richTitleState(autoplay) {
    return {
        activePlayers: 2,
        documentRequests: [11, 22],
        loadCount: 2,
        playback: [
            {autoplay, documentId: 11, loop: autoplay, removed: false},
            {autoplay, documentId: 22, loop: autoplay, removed: false}
        ]
    };
}

test.describe('folder reorder desktop rail', () => {
    test.use({viewport: {width: 1440, height: 900}});

    test('reorders with pointer, persists through remount, and writes once', async({page, runtimeErrors}) => {
        await openHarness(page);
        const source = page.getByTestId('folder-item-3').locator('.folder-reorder-handle');
        const target = page.getByTestId('folder-item-2');
        const sourceBox = await source.boundingBox();
        const targetBox = await target.boundingBox();
        await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + 4, {steps: 8});
        await page.mouse.up();
        await expect.poll(() => page.evaluate(() => window.__folderReorderE2E.getState())).toEqual({order: [0, 3, 2, 4], writes: 1});
        await page.evaluate(() => window.__folderReorderE2E.remount());
        await expect(page.getByTestId('folder-order-reflection')).toHaveText('0,3,2,4');
        expect(runtimeErrors).toEqual([]);
    });

    test('keeps selection reactive without changing folder order', async({page, runtimeErrors}) => {
        await openHarness(page);
        await page.getByTestId('folder-item-3').locator('.folders-sidebar__folder-activation').evaluate((element) => element.click());
        await expect(page.getByTestId('folder-item-3')).toHaveClass(/folders-sidebar__folder-item--selected/);
        await expect(page.getByTestId('folder-order-reflection')).toHaveText('0,2,3,4');
        expect(await page.evaluate(() => window.__folderReorderE2E.getState())).toEqual({order: [0, 2, 3, 4], writes: 0});
        expect(runtimeErrors).toEqual([]);
    });

    test('updates native emoji, unread badges, and removes the rail cleanly', async({page, runtimeErrors}) => {
        await openHarness(page);
        const item = page.getByTestId('folder-item-2');
        await expect(item.locator('.folders-sidebar__folder-item-native-emoji')).toHaveText('🧭');
        await expect(item.locator('.identity-glyph')).toHaveText('2');

        await page.evaluate(() => window.__folderReorderE2E.setItem(2, {
            emojiIcon: '📁',
            name: 'Updated folder',
            notifications: {count: 9, muted: true}
        }));
        await expect(item.locator('.folders-sidebar__folder-item-native-emoji')).toHaveText('📁');
        await expect(item.locator('.folders-sidebar__folder-item-name')).toHaveText('Updated folder');
        await expect(item.locator('.folders-sidebar__folder-item-badge')).toHaveClass(/badge-gray/);
        await expect(item.locator('.identity-glyph')).toHaveText('9');

        await page.evaluate(() => window.__folderReorderE2E.unmountRail());
        await expect(page.getByTestId('folders-sidebar-list')).toHaveCount(0);
        await expect.poll(() => page.evaluate(() => window.__folderReorderE2E.getLifecycle())).toEqual({mounts: 0, unmounts: 1});
        await page.evaluate(() => window.__folderReorderE2E.mountRail());
        await expect(page.getByTestId('folders-sidebar-list')).toBeVisible();
        await expect.poll(() => page.evaluate(() => window.__folderReorderE2E.getLifecycle())).toEqual({mounts: 1, unmounts: 1});
        await expect(page.getByTestId('folder-item-2').locator('.folders-sidebar__folder-item-native-emoji')).toHaveText('📁');
        expect(runtimeErrors).toEqual([]);
    });

    test('preserves multiple non-edge folder title custom emoji entities', async({page, runtimeErrors}) => {
        await openHarness(page);
        const title = page.getByTestId('folder-rich-title');
        await expect.poll(() => page.evaluate(() => window.__folderReorderE2E.getRichTitleState())).toEqual(richTitleState(true));
        const segments = await title.evaluate((element) => [
            ...element.querySelectorAll(':scope > span, :scope > .folders-sidebar__folder-item-animated-icon')
        ].map((node) => node.querySelector('[data-document-id]')?.dataset.documentId || node.textContent));
        expect(segments).toEqual(['A', '11', 'B', '22', 'C']);
        expect(runtimeErrors).toEqual([]);
    });

    test('reconfigures mounted folder title Lottie playback without duplicate players', async({page, runtimeErrors}) => {
        await openHarness(page);
        await expect.poll(() => page.evaluate(() => window.__folderReorderE2E.getRichTitleState().activePlayers)).toBe(2);

        await page.evaluate(() => window.__folderReorderE2E.setTitleDontAnimate(true));
        await expect(page.getByTestId('folder-rich-title').locator('[data-document-id="11"]')).toHaveAttribute('data-autoplay', 'false');
        await expect.poll(() => page.evaluate(() => window.__folderReorderE2E.getRichTitleState())).toEqual(richTitleState(false));

        await page.evaluate(() => window.__folderReorderE2E.setTitleDontAnimate(false));
        await expect(page.getByTestId('folder-rich-title').locator('[data-document-id="22"]')).toHaveAttribute('data-loop', 'true');
        await expect.poll(() => page.evaluate(() => window.__folderReorderE2E.getRichTitleState())).toEqual(richTitleState(true));
        expect(runtimeErrors).toEqual([]);
    });

    test('supports keyboard pickup, movement, cancellation, and the All Chats lock', async({page, runtimeErrors}) => {
        await openHarness(page);
        await expect(page.getByTestId('folder-item-0').locator('.folder-reorder-handle')).toHaveCount(0);
        const handle = page.getByTestId('folder-item-3').locator('.folder-reorder-handle');
        await handle.focus();
        await page.keyboard.press('Space');
        await expect(handle).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('.folder-reorder-announcement')).toContainText('Picked up Folder 3');
        await page.keyboard.press('ArrowUp');
        await expect(page.getByTestId('folder-order-reflection')).toHaveText('0,3,2,4');
        await expect(handle).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('folder-order-reflection')).toHaveText('0,2,3,4');
        await expect(handle).toHaveAttribute('aria-pressed', 'false');
        expect(await page.evaluate(() => window.__folderReorderE2E.getState())).toEqual({order: [0, 2, 3, 4], writes: 0});
        await handle.focus();
        await page.keyboard.press('Space');
        await page.keyboard.press('End');
        await page.keyboard.press('Enter');
        await expect.poll(() => page.evaluate(() => window.__folderReorderE2E.getState())).toEqual({order: [0, 2, 4, 3], writes: 1});
        expect(runtimeErrors).toEqual([]);
    });

    test('keeps the shell rail at 72px', async({page}) => {
        await openHarness(page);
        await expect(page.getByTestId('folder-reorder-harness').locator('.folders-sidebar')).toHaveCSS('width', '72px');
    });

    test('centers the production folder glyph inside its shared icon box', async({page, runtimeErrors}) => {
        await openHarness(page);
        const alignment = await page.getByTestId('folder-item-0').evaluate((item) => {
            const activation = item.querySelector('.folders-sidebar__folder-activation');
            const icon = item.querySelector('.folders-sidebar__folder-item-icon');
            const activationRect = activation.getBoundingClientRect();
            const iconRect = icon.getBoundingClientRect();
            return {
                icon: {height: iconRect.height, width: iconRect.width},
                x: Math.abs((activationRect.left + activationRect.width / 2) - (iconRect.left + iconRect.width / 2))
            };
        });
        expect(alignment.icon).toEqual({height: 32, width: 32});
        expect(alignment.x).toBeLessThanOrEqual(.5);
        expect(runtimeErrors).toEqual([]);
    });

    test('centers native emoji in the same optical icon box', async({page, runtimeErrors}) => {
        await openHarness(page);
        const alignment = await page.getByTestId('folder-item-2').evaluate((item) => {
            const activation = item.querySelector('.folders-sidebar__folder-activation');
            const icon = item.querySelector('.folders-sidebar__folder-item-animated-icon');
            const activationRect = activation.getBoundingClientRect();
            const iconRect = icon.getBoundingClientRect();
            return {
                icon: {height: iconRect.height, width: iconRect.width},
                x: Math.abs((activationRect.left + activationRect.width / 2) - (iconRect.left + iconRect.width / 2))
            };
        });
        expect(alignment.icon).toEqual({height: 32, width: 32});
        expect(alignment.x).toBeLessThanOrEqual(.5);
        expect(runtimeErrors).toEqual([]);
    });

    test('mirrors rail placement and logical badge alignment in RTL', async({page, runtimeErrors}) => {
        await openHarness(page);
        await page.evaluate(() => document.documentElement.dir = 'rtl');
        const geometry = await page.getByTestId('folder-reorder-harness').evaluate((root) => {
            const rail = root.querySelector('.folders-sidebar').getBoundingClientRect();
            const item = root.querySelector('[data-testid="folder-item-2"]').getBoundingClientRect();
            const badge = root.querySelector('[data-testid="folder-item-2"] .folders-sidebar__folder-item-badge').getBoundingClientRect();
            return {
                badgeIsAtInlineEnd: badge.left + badge.width / 2 < item.left + item.width / 2,
                viewportEndGap: window.innerWidth - rail.right
            };
        });
        expect(geometry.badgeIsAtInlineEnd).toBe(true);
        expect(geometry.viewportEndGap).toBeCloseTo(8, 0);
        expect(runtimeErrors).toEqual([]);
    });
});

test.describe('responsive folder order reflection', () => {
    test('mounts at the first desktop pixel above the shared boundary', async({page, runtimeErrors}) => {
        await page.setViewportSize({width: 926, height: 800});
        await openHarness(page);
        await expect(page.getByTestId('folders-sidebar-list')).toBeVisible();
        expect(runtimeErrors).toEqual([]);
    });

    for(const width of [925, 600]) {
        test(`does not mount rail listeners at ${width}px and retains order reflection`, async({page, runtimeErrors}) => {
            await page.setViewportSize({width, height: 800});
            await page.goto(url, {waitUntil: 'domcontentloaded'});
            await expect(page.getByTestId('folders-sidebar-list')).toHaveCount(0);
            await expect(page.getByTestId('folder-order-reflection')).toHaveText('0,2,3,4');
            expect(runtimeErrors).toEqual([]);
        });
    }
});

test.describe('folder reorder touch', () => {
    test.use({hasTouch: true, viewport: {width: 1440, height: 900}});

    test('reorders after the touch long-press gesture', async({page, context, runtimeErrors}) => {
        await openHarness(page);
        const sourceBox = await page.getByTestId('folder-item-3').locator('.folder-reorder-handle').boundingBox();
        const targetBox = await page.getByTestId('folder-item-2').boundingBox();
        const client = await context.newCDPSession(page);
        const x = sourceBox.x + sourceBox.width / 2;
        const y = sourceBox.y + sourceBox.height / 2;
        await client.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]});
        await page.waitForTimeout(650);
        await client.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{x: targetBox.x + targetBox.width / 2, y: targetBox.y + targetBox.height / 2}]
        });
        await client.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
        await expect.poll(() => page.evaluate(() => window.__folderReorderE2E.getState())).toEqual({order: [0, 3, 2, 4], writes: 1});
        expect(runtimeErrors).toEqual([]);
    });
});
