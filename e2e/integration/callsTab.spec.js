import {expect, test} from './telegram';

test('recent calls and the new call action fit narrow and wide screens', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {
    action: {
      _: 'messageActionPhoneCall',
      pFlags: {video: true},
      call_id: '1',
      reason: {_: 'phoneCallDiscardReasonHangup'},
      duration: 65
    }
  });
  await boot([alice]);
  await page.locator('[data-navigation-id="calls"]').click();
  const tab = page.getByTestId('calls-tab');
  await expect(tab.getByTestId('call-row')).toContainText('Incoming (1 min 5 sec)');
  for(const width of [390, 900]) {
    await page.setViewportSize({width, height: 700});
    await expect(tab.getByTestId('create-new-call')).toBeVisible();
    expect(await tab.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});
