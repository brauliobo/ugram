import {peerKey, peerUser} from '../../telegramApi/world/entities';
import {setPeerBlocked} from '../../telegramApi/world/contacts';
import {openPrivacy} from './security';

it('unblocks just the chosen user from the blocked list', async() => {
  let bob;
  const {server, user} = await openPrivacy((world, alice) => {
    bob = world.addUser({firstName: 'Bob'});
    const carol = world.addUser({firstName: 'Carol'});
    const others = Array.from({length: 49}, (_, index) => world.addUser({firstName: 'Blocked' + index}));
    for(const contact of [bob, ...others, carol]) setPeerBlocked(world, alice.id, peerKey(peerUser(contact.id)), true);
  });
  await user.click('[data-testid=privacy-row-blocked-users]:not([aria-disabled=true])');
  const row = '[data-testid=blocked-users-list] .chatlist-chat';
  expect((await server.request('contacts.getBlocked')).params).toMatchObject({offset: 0, limit: 50});
  await user.scrollToEnd('.blocked-users-container .chatlist-container');
  await user.see(row, 'Carol');
  expect(server.requestsOf('contacts.getBlocked')[1].params).toMatchObject({offset: 50, limit: 50});
  await user.contextMenu(row, 'Bob');
  await user.click('#blocked-users-contextmenu.active .btn-menu-item', 'Unblock');
  expect((await server.request('contacts.unblock')).params.id.user_id).toBe(bob.id);
  await user.gone(row, 'Bob');
  await user.see(row, 'Carol');
});
