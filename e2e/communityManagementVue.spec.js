import { expect, test } from './fixtures';
async function mount(page, kind) {
    await page.evaluate(async ({ modulePath, nextKind }) => {
        const { mountCommunityManagementE2E } = await import(modulePath);
        mountCommunityManagementE2E(nextKind);
    }, {
        modulePath: '/src/vue/settings/communityManagementE2eHarness.js',
        nextKind: kind
    });
}
test('migrates community creation without an authenticated account', async ({ page, runtimeErrors }) => {
    await page.setViewportSize({width: 744, height: 900});
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.documentElement.dir = 'rtl');
    await mount(page, 'create');
    await expect(page.getByTestId('community-create-tab')).toBeVisible();
    await expect(page.getByTestId('community-create-name')).toBeFocused();
    await page.getByTestId('community-create-source').click();
    await expect.poll(() => page.evaluate(() => window.__communityManagementVueE2E.opened)).toEqual(['settings']);
    await page.getByTestId('community-create-avatar-control').click();
    await page.getByTestId('community-create-mode-admins-row').click();
    await expect(page.getByTestId('community-create-mode-admins')).toBeChecked();
    await page.getByTestId('community-create-name').fill('E2E Community');
    await page.getByTestId('community-create-name').press('Enter');
    await expect.poll(() => page.evaluate(() => {
        const state = window.__communityManagementVueE2E;
        return {
            avatarCalls: state.avatarCalls,
            createCalls: state.createCalls,
            notifications: state.notifications,
            opened: state.opened,
            order: state.order
        };
    })).toEqual({
        avatarCalls: [{ chatId: 300, hasFile: true }],
        createCalls: 1,
        notifications: ['Community.Created'],
        opened: ['settings', 'edit'],
        order: ['create', 'mode', 'avatar', 'edit']
    });
    expect(await page.getByTestId('community-create-tab').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.evaluate(() => window.__communityManagementVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
test('migrates community editing without an authenticated account', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await mount(page, 'edit');
    await expect(page.getByTestId('community-edit-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('community-edit-linked-peer')).toHaveAttribute('data-visibility', 'visible');
    await page.getByTestId('community-edit-name').fill('E2E Renamed');
    await page.getByTestId('community-edit-description').fill('E2E Description');
    await expect(page.getByTestId('community-edit-save')).toBeEnabled();
    await page.getByTestId('community-edit-save').click();
    await expect.poll(() => page.evaluate(() => {
        const state = window.__communityManagementVueE2E;
        return { title: state.editTitleCalls, about: state.editAboutCalls, closed: state.closed };
    })).toEqual({
        title: [{ chatId: 100, title: 'E2E Renamed' }],
        about: [{ chatId: 100, about: 'E2E Description' }],
        closed: 1
    });
    await page.evaluate(() => window.__communityManagementVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
test('migrates community add and visibility navigation without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await mount(page, 'add-group');
    await expect(page.getByTestId('community-add-group-tab')).toHaveAttribute('data-ready', 'true');
    await page.getByTestId('community-add-group-create').click();
    await expect.poll(() => page.evaluate(() => window.__communityManagementVueE2E.opened)).toEqual(['create']);
    await expect(page.getByTestId('community-option-100')).toBeVisible();
    await page.getByTestId('community-option-100').click();
    await expect.poll(() => page.evaluate(() => window.__communityManagementVueE2E.opened)).toEqual(['create', 'settings']);
    await page.evaluate(() => window.__communityManagementVueE2E.destroy());
    await mount(page, 'settings');
    await expect(page.getByTestId('community-chat-settings-peer')).toBeVisible();
    await expect(page.getByTestId('community-chat-settings-peer')).not.toHaveAttribute('role', 'button');
    await page.getByTestId('community-chat-settings-hidden').evaluate((element) => {
        const input = element;
        input.checked = true;
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.getByTestId('community-chat-settings-hidden')).toBeChecked();
    await page.getByTestId('community-chat-settings-save').click();
    await expect.poll(() => page.evaluate(() => {
        const state = window.__communityManagementVueE2E;
        return { visibility: state.visibilityCalls, closed: state.closed };
    })).toEqual({
        visibility: [{ communityId: 100, peerId: -200, action: 'hidden' }],
        closed: 1
    });
    await page.evaluate(() => window.__communityManagementVueE2E.destroy());
    await mount(page, 'settings');
    await page.getByTestId('community-chat-settings-cancel').click();
    await expect.poll(() => page.evaluate(() => window.__communityManagementVueE2E.closed)).toBe(1);
    await page.evaluate(() => window.__communityManagementVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
test('migrates adding a chat to a community without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.setViewportSize({ width: 390, height: 844 });
    await mount(page, 'add-chat');
    await expect(page.getByTestId('community-add-chat-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('community-candidate--203')).toBeVisible();
    await expect(page.getByTestId('community-candidate-204')).toBeVisible();
    await page.getByTestId('community-add-chat-search').fill('e2e_bot');
    await expect(page.getByTestId('community-candidate--203')).toBeHidden();
    await expect(page.getByTestId('community-candidate-204')).toBeVisible();
    await page.getByTestId('community-add-chat-search').fill('');
    await page.getByTestId('community-candidate--203').click();
    await expect.poll(() => page.evaluate(() => window.__communityManagementVueE2E.opened)).toEqual(['settings']);
    await page.getByTestId('community-add-chat-new-group').click();
    await expect.poll(() => page.evaluate(() => window.__communityManagementVueE2E.opened)).toEqual(['settings', 'new-group', 'settings']);
    await page.getByTestId('community-add-chat-new-channel').click();
    await expect.poll(() => page.evaluate(() => window.__communityManagementVueE2E.opened)).toEqual(['settings', 'new-group', 'settings', 'new-channel', 'settings']);
    await page.evaluate(() => window.__communityManagementVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
test('migrates pending-request interactions without sticky-toolbar interception', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.setViewportSize({ width: 390, height: 844 });
    await mount(page, 'pending');
    await expect(page.getByTestId('community-pending-requests-tab')).toHaveAttribute('data-ready', 'true');
    await page.getByTestId('community-pending-settings').click();
    await page.getByTestId('community-pending-request-row').first().click();
    await expect.poll(() => page.evaluate(() => window.__communityManagementVueE2E.opened)).toEqual(['edit', 'request']);
    const add = page.getByTestId('community-pending-add').first();
    await expect(add).toBeVisible();
    await expect(add).toBeEnabled();
    expect(await add.evaluate((button) => {
        const bounds = button.getBoundingClientRect();
        const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
        return hit === button || button.contains(hit);
    })).toBe(true);
    await add.click();
    await expect.poll(() => page.evaluate(() => window.__communityManagementVueE2E.singleRequestCalls)).toEqual([
        { communityId: 100, peerId: -202, reject: false }
    ]);
    await page.locator('[data-testid="community-pending-request-row"][data-peer-id="-207"]')
        .getByTestId('community-pending-decline').click();
    await expect.poll(() => page.evaluate(() => window.__communityManagementVueE2E.singleRequestCalls)).toEqual([
        { communityId: 100, peerId: -202, reject: false },
        { communityId: 100, peerId: -207, reject: true }
    ]);
    await page.getByTestId('community-pending-add-all').click();
    await expect.poll(() => page.evaluate(() => {
        const state = window.__communityManagementVueE2E;
        return { bulk: state.bulkRequestCalls, confirm: state.confirmAllCalls, closed: state.closed };
    })).toEqual({ bulk: [{ reject: false }], confirm: [{ reject: false, count: 2 }], closed: 1 });
    await page.evaluate(() => window.__communityManagementVueE2E.destroy());
    await page.setViewportSize({ width: 820, height: 1180 });
    await mount(page, 'pending');
    await page.getByTestId('community-pending-decline-all').click();
    await expect.poll(() => page.evaluate(() => {
        const state = window.__communityManagementVueE2E;
        return { bulk: state.bulkRequestCalls, confirm: state.confirmAllCalls, closed: state.closed };
    })).toEqual({ bulk: [{ reject: true }], confirm: [{ reject: true, count: 2 }], closed: 1 });
    await page.evaluate(() => window.__communityManagementVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
