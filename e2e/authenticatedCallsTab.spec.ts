import {expect, test} from './authenticatedFixtures';

test('opens the dedicated Calls tab from the desktop phone toolbar', async({authenticatedPage: page, runtimeErrors}) => {
  await expect(page.locator('#page-chats')).toBeVisible();

  const bottomBar = page.locator('.ugram-sidebar-bottom-bar');
  if(!(await bottomBar.isVisible())) {
    test.skip(true, 'The desktop bottom navigation is not visible at this viewport');
  }

  await bottomBar.getByRole('button', {name: 'Calls'}).click();
  await expect(page.getByTestId('calls-tab')).toBeVisible();
  await expect(page.getByTestId('create-new-call')).toBeVisible();
  expect(runtimeErrors).toEqual([]);
});
