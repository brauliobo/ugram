import {expect, test} from '../telegram';

test('opens the group’s current live locations and jumps to a participant', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const group = world.addGroup({title: 'Book club', creator: alice, members: [bob, carol]});
  for(const [index, sender] of [bob, carol].entries()) {
    world.send(sender.id, group.peer, {
      media: {
        _: 'messageMediaGeoLive', pFlags: {}, period: 28800,
        geo: {_: 'geoPoint', pFlags: {}, lat: 0, long: index, access_hash: '0'}
      }
    });
  }
  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Book club'}).click();
  await page.locator('.geo-footer-title button').last().click();
  const popup = page.getByTestId('live-locations');
  await expect(popup).toContainText('Bob');
  await expect(popup).toContainText('Carol');
  const {params} = await telegram.request('messages.getRecentLocations');
  expect(params.peer.chat_id).toBe(group.peer.chat_id);
  await popup.getByRole('button', {name: /Bob/}).click();
  await expect(popup).toBeHidden();
});
