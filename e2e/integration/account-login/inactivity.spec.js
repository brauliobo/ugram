import {expect, test} from '../telegram';
import {closeCurrentLeftTab, openSettingsFromMenu} from '../settings/helpers';

test('chooses independent inactivity periods for the account and other devices on mobile', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  telegram.world.account(alice.id).authorizationTtlDays = 90;
  await page.setViewportSize({width: 390, height: 844});
  await boot([alice]);
  const settings = await openSettingsFromMenu(page);
  const select = async(id, days) => {
    const button = page.getByTestId(id);
    await button.click();
    await page.locator(`.standard-select-menu [data-value="${days}"]`).click();
    await expect(button).toHaveAttribute('data-value', days);
  };
  await settings.getByTestId('settings-row-privacy').click();
  await select('account-inactivity', '182');
  await closeCurrentLeftTab(page);
  await settings.getByTestId('settings-row-active-sessions').click();
  await select('active-sessions-ttl-select', '30');
  expect(telegram.requestsOf('account.setAccountTTL')[0].params.ttl.days).toBe(182);
  expect(telegram.requestsOf('account.setAuthorizationTTL')[0].params.authorization_ttl_days).toBe(30);
});
