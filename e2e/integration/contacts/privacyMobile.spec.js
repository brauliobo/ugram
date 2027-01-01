import {test, expect} from '../telegram';
import {closeCurrentLeftTab, enterSettingsSubtab} from '../settings/helpers';

test.use({viewport: {width: 390, height: 844}});

test('edits close friends on a narrow screen in both themes', async({page, telegram, boot}, info) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.addContact(alice, bob);
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello'});
  await boot([alice]);
  await page.locator('#column-left .sidebar-tools-button').click();
  await page.locator('.btn-menu.active').getByRole('menuitem', {name: /Settings/}).click();
  const settings = page.getByTestId('settings-overview');
  for(const theme of ['light', 'night']) {
    if(theme === 'night') {
      const general = await enterSettingsSubtab(settings, page, 'settings-row-general', 'general-settings');
      await general.getByTestId('general-theme-night').click();
      await expect(page.locator('html')).toHaveClass(/night/);
      await closeCurrentLeftTab(page);
    }
    await enterSettingsSubtab(settings, page, 'settings-row-privacy', 'privacy-and-security-settings');
    const section = page.getByTestId('contact-privacy');
    await expect(section.getByText('Suggest Frequent Contacts')).toBeVisible();
    await expect(page.getByTestId('privacy-and-security-settings')).toHaveAttribute('aria-busy', 'false');
    await page.screenshot({path: info.outputPath(theme + '-contacts.png'), animations: 'disabled'});
    await section.getByRole('button', {name: 'Close Friends'}).click();
    const picker = page.getByTestId('pick-user-popup');
    await picker.locator('.chatlist-chat', {hasText: 'Bob'}).click();
    await page.screenshot({path: info.outputPath(theme + '-friends.png'), animations: 'disabled'});
    await picker.getByRole('button', {name: 'Save', exact: true}).click();
    await expect(picker).toBeHidden();
    await closeCurrentLeftTab(page);
  }
  expect(telegram.requestsOf('contacts.editCloseFriends').map(({params}) => params.id)).toEqual([[bob.id], []]);
});
