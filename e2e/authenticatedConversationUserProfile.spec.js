import {expect, test} from './authenticatedFixtures';

test('opens a message sender avatar in the user profile modal', async({authenticatedPage: page, runtimeErrors}) => {
    await expect(page.locator('#page-chats')).toBeVisible();

    const senderAvatars = page.locator('#column-center .bubbles-group-avatar.user-avatar[data-peer-id]:visible');
    const senderAvatarIndex = await senderAvatars.evaluateAll((avatars) => avatars.findIndex((avatar) => {
        const peerId = Number(avatar.dataset.peerId);
        return Number.isFinite(peerId) && peerId > 0;
    }));
    if(senderAvatarIndex === -1) {
        test.skip(true, 'The authorized conversation has no visible user sender avatar');
    }

    const hashBeforeProfile = await page.evaluate(() => location.hash);
    await senderAvatars.nth(senderAvatarIndex).click();

    const profile = page.locator('.popup-user-profile.active');
    await expect(profile).toBeVisible();
    await expect(profile.locator('.profile-content')).toBeVisible();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe(hashBeforeProfile);
    await profile.locator('.popup-close').click();
    await expect(profile).toHaveCount(0);

    expect(runtimeErrors).toEqual([]);
});

test('keeps chat-list user rows on conversation navigation', async({authenticatedPage: page, runtimeErrors}) => {
    await expect(page.locator('#page-chats')).toBeVisible();

    const dialogRows = page.locator('#chatlist-container .chatlist-chat[data-peer-id]:visible:not(.active):not([data-thread-id])');
    const dialogRowIndex = await dialogRows.evaluateAll((rows) => rows.findIndex((row) => {
        const peerId = Number(row.dataset.peerId);
        return Number.isFinite(peerId) && peerId > 0;
    }));
    if(dialogRowIndex === -1) {
        test.skip(true, 'The authorized chat list has no inactive user conversation');
    }

    const dialogPeerId = await dialogRows.nth(dialogRowIndex).getAttribute('data-peer-id');
    const dialogRow = page.locator(`#chatlist-container .chatlist-chat[data-peer-id="${dialogPeerId}"]:not([data-thread-id])`).first();
    await dialogRow.locator('.dialog-title').click();
    await expect(page.locator('.popup-user-profile.active')).toHaveCount(0);
    await expect(dialogRow).toHaveClass(/active/);

    expect(runtimeErrors).toEqual([]);
});
