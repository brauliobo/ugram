import {expect, test} from './fixtures';

async function mountHarness(page) {
    await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
    await page.evaluate(async(modulePath) => {
        const {mountConversationUserProfileE2E} = await import(modulePath);
        mountConversationUserProfileE2E();
    }, '/src/components/chat/conversationUserProfileE2eHarness.js');
}

async function expectPopupWithinViewport(page, minimumMargin) {
    const geometry = await page.locator('.popup-user-profile.active .popup-container').evaluate((container) => {
        const bounds = container.getBoundingClientRect();
        return {
            height: bounds.height,
            left: bounds.left,
            right: innerWidth - bounds.right,
            viewportHeight: innerHeight,
            width: bounds.width
        };
    });

    expect(geometry.left).toBeGreaterThanOrEqual(minimumMargin - 1);
    expect(geometry.right).toBeGreaterThanOrEqual(minimumMargin - 1);
    expect(geometry.height).toBeLessThanOrEqual(geometry.viewportHeight);
    return geometry;
}

test('uses the production sender avatar and profile dialog path on docked desktop', async({page, runtimeErrors}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await mountHarness(page);

    const avatar = page.locator('.bubbles-group-avatar[data-testid="message-sender-avatar"]');
    await expect(avatar).toHaveAttribute('role', 'button');
    await expect(avatar).toHaveAttribute('tabindex', '0');
    await expect(avatar).toHaveAccessibleName('Open profile');
    await avatar.focus();
    await page.keyboard.press('Enter');

    const popup = page.locator('.popup-user-profile.active');
    await expect(popup).toBeVisible();
    await expect(popup).toHaveAttribute('role', 'dialog');
    await expect(popup).toHaveAttribute('aria-modal', 'true');
    await expect(popup.locator('.profile-content')).toBeVisible();
    await expect(popup).toContainText('Deterministic profile rendered through the production profile surface.');
    await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toEqual({
        conversationNavigations: 0
    });

    const geometry = await expectPopupWithinViewport(page, 48);
    expect(geometry.width).toBeGreaterThanOrEqual(527);
    expect(geometry.width).toBeLessThanOrEqual(529);

    const close = popup.locator('.popup-close');
    await expect(close).toHaveAccessibleName('Close');
    await close.click();
    await expect(popup).toHaveCount(0);

    await page.getByTestId('chat-list-row').click();
    await expect(page.locator('.popup-user-profile.active')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toEqual({
        conversationNavigations: 1
    });

    await page.evaluate(() => window.__conversationUserProfileE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});

test('keeps sender-avatar navigation on mobile and floating tablet layouts', async({page, runtimeErrors}) => {
    await page.setViewportSize({width: 420, height: 640});
    await mountHarness(page);
    const avatar = page.getByTestId('message-sender-avatar');

    await avatar.click();
    await expect(page.locator('.popup-user-profile.active')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toEqual({
        conversationNavigations: 1
    });

    await page.setViewportSize({width: 800, height: 700});
    await page.waitForTimeout(50);
    await avatar.focus();
    await page.keyboard.press('Space');
    await expect(page.locator('.popup-user-profile.active')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toEqual({
        conversationNavigations: 2
    });

    await page.evaluate(() => window.__conversationUserProfileE2E.openProfileDirectly());
    const popup = page.locator('.popup-user-profile.active');
    await expect(popup.locator('.profile-content')).toBeVisible();
    await expectPopupWithinViewport(page, 48);
    await popup.getByRole('button', {name: 'Close'}).click();

    await page.evaluate(() => window.__conversationUserProfileE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
