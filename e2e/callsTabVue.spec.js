import {expect, test} from './fixtures';
test('renders deterministic call history and completes redial and create-call flows', async({page, runtimeErrors}) => {
    await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
    await page.evaluate(async(modulePath) => {
        const {mountCallsTabE2E} = await import(modulePath);
        mountCallsTabE2E();
    }, '/src/components/sidebarLeft/tabs/callsE2eHarness.js');
    await expect(page.getByTestId('calls-tab')).toBeVisible();
    await expect(page.getByTestId('recent-calls-list')).toBeVisible();
    await expect(page.getByTestId('create-new-call')).toContainText('Create New Call');
    const rows = page.getByTestId('call-row');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('Anderson Carli MMS');
    await expect(rows.nth(0)).toContainText('Outgoing');
    await expect(rows.nth(0)).toContainText('15 min');
    await expect(rows.nth(0).locator('.calls-row__status-icon')).toHaveClass(/tgico-videocamera/);
    await expect(rows.nth(1)).toContainText('Missed');
    await expect(rows.nth(1).locator('.calls-row__subtitle')).toHaveClass(/calls-row__subtitle--missed/);
    await expect(rows.nth(2)).toContainText('Outgoing');
    await expect(rows.nth(2)).toContainText('44 sec');
    await expect(rows.nth(3)).toContainText('Incoming');
    await expect(rows.nth(3)).toContainText('1 min 53 sec');
    for(const row of await rows.all()) {
        await expect(row.locator('.calls-row__date')).not.toHaveText('');
        await expect(row.locator('.calls-row__date')).not.toContainText('[object HTMLSpanElement]');
        await expect(row.locator('time[datetime]')).toHaveCount(1);
    }

    await rows.nth(2).click();
    await expect.poll(() => page.evaluate(() => window.__callsTabVueE2E.startedUserIds)).toEqual([42]);
    await page.getByTestId('create-new-call').click();
    const picker = page.getByRole('dialog', {name: 'Select a contact'});
    await expect(picker).toBeVisible();
    await picker.getByTestId('create-call-recipient').click();
    await expect.poll(() => page.evaluate(() => window.__callsTabVueE2E.startedUserIds)).toEqual([42, 41]);
    await expect.poll(() => page.evaluate(() => window.__callsTabVueE2E.historyRequests)).toBe(1);
    await page.evaluate(() => window.__callsTabVueE2E.destroy());
    await expect(page.locator('.calls-tab-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
