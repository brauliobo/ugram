import {expect, test} from './fixtures';

test('centers the production Saved Messages icon inside its 72px avatar', async({page, runtimeErrors}) => {
    await page.goto('/?vueSmoke=1&avatarSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
    const avatar = page.getByTestId('saved-avatar-production');
    const icon = avatar.locator('.avatar-icon-saved');
    await expect(avatar).toBeVisible({timeout: 20_000});
    await expect(icon).toBeVisible();

    const geometry = await avatar.evaluate((avatarElement) => {
        const iconElement = avatarElement.querySelector('.avatar-icon-saved');
        const avatarRect = avatarElement.getBoundingClientRect();
        const iconRect = iconElement.getBoundingClientRect();
        const style = getComputedStyle(iconElement);
        return {
            avatar: {height: avatarRect.height, width: avatarRect.width},
            centerDelta: {
                x: Math.abs((avatarRect.left + avatarRect.width / 2) - (iconRect.left + iconRect.width / 2)),
                y: Math.abs((avatarRect.top + avatarRect.height / 2) - (iconRect.top + iconRect.height / 2))
            },
            display: style.display,
            icon: {height: iconRect.height, width: iconRect.width},
            lineHeight: style.lineHeight
        };
    });

    expect(geometry.avatar).toEqual({height: 72, width: 72});
    expect(geometry.icon).toEqual({height: 72, width: 72});
    expect(geometry.display).toBe('inline-flex');
    expect(geometry.centerDelta.x).toBeLessThanOrEqual(0.5);
    expect(geometry.centerDelta.y).toBeLessThanOrEqual(0.5);
    expect(Number.parseFloat(geometry.lineHeight)).toBeGreaterThan(0);
    expect(runtimeErrors).toEqual([]);
});
