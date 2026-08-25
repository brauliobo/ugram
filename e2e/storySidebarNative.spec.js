import {expect, test} from './fixtures';

test('story rail and sidebar-right native owners mount and clean up', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async() => {
    const {mountStorySidebarNativeE2E} = await import('/src/vue/community/storySidebarNativeE2eHarness.js');
    mountStorySidebarNativeE2E();
  });
  await expect(page.getByTestId('native-sidebar-boosts')).toHaveAttribute('data-tab-class', 'AppBoostsTab');
  await expect(page.getByTestId('native-sidebar-poll-results')).toHaveAttribute('data-tab-class', 'AppPollResultsTab');
  await expect(page.getByTestId('native-sidebar-saved-music')).toHaveAttribute('data-tab-class', 'AppSavedMusicTab');
  await expect(page.getByTestId('native-sidebar-statistics')).toHaveAttribute('data-tab-class', 'AppStatisticsTab');
  await page.getByTestId('stories-rail').getByRole('button').click();
  await expect.poll(() => page.evaluate(() => window.__storySidebarNativeE2E.state.selectedPeer)).toBe(101);
  await page.evaluate(() => window.__storySidebarNativeE2E.destroy());
  await expect(page.getByTestId('stories-rail')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
