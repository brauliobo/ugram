import {chatWithBob} from '../chat';
import {addTopPeer} from '../../telegramApi/world/shell';

it('removes a person from frequent suggestions without deleting their chat', async() => {
  const {user, server, bob} = await chatWithBob((world, alice, bob) => addTopPeer(world, alice, bob));
  await user.see('.chatlist-chat', 'Bob');
  (await user.see('.item-main .input-search-input')).focus();
  await user.contextMenu('#search-container .search-group-people .chatlist-chat', 'Bob');
  await user.click('.btn-menu.active .btn-menu-item', 'Remove from Frequent');
  const removed = await server.request('contacts.resetTopPeerRating');
  expect(removed.params.peer.user_id).toBe(bob.id);
  expect(removed.params.category._).toBe('topPeerCategoryCorrespondents');
  await user.gone('#search-container .search-group-people .chatlist-chat', 'Bob');
  await user.see('.chatlist-chat', 'Bob');
});
