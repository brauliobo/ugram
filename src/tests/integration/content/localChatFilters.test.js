import {chatWithBob, peerUser} from '../chat';
import {giveViewportHeight, seeChatOrder} from '../chatlist/helpers';
import {closeActiveLeftTab} from '../settings/helpers';
import {closePrivacy, openPrivacy} from './privacy';
import {addSuggestedFilter, setDialogFilter} from '../../telegramApi/world/chatlist';

it('keeps a contacts folder on this device and shows excluded chats again in All Chats', async() => {
  giveViewportHeight();
  const {server, user} = await chatWithBob((world, alice, bob) => {
    const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
    world.addContact(alice, bob);
    world.send(carol.id, peerUser(alice), {text: 'Hello from Carol'});
    setDialogFilter(world, alice.id, 2, {title: 'Groups', pFlags: {groups: true}}, {notify: false});
    addSuggestedFilter(world, alice.id, 3, {title: 'Contacts', pFlags: {contacts: true}}, 'Only contacts');
  });
  await seeChatOrder(server, ['Carol', 'Bob']);
  await openPrivacy(user);
  await user.click('[data-testid="ugram-filters-enabled"]');
  await closePrivacy(user);

  const tabs = '#folders-tabs .menu-horizontal-div-item';
  await user.contextMenu(`${tabs}[data-filter-id="0"]`);
  await user.click('.btn-menu.active .btn-menu-item', 'Edit folders');
  await user.click('[data-testid="chat-folder-suggested-3"] [data-testid="chat-folder-add-suggested"]');
  await user.gone('[data-testid="chat-folder-suggested-3"]');
  await closeActiveLeftTab(user);
  const contacts = await user.click(tabs, 'Contacts');
  const folder = `#folders-container .folders-scrollable[data-filter-id="${contacts.dataset.filterId}"]`;
  expect(server.requestsOf('messages.updateDialogFilter')).toHaveLength(0);
  await seeChatOrder(server, ['Bob'], folder);
  await user.click(`${tabs}[data-filter-id="0"]`);
  await seeChatOrder(server, ['Carol', 'Bob'], '#folders-container .folders-scrollable[data-filter-id="0"]');
  expect(server.requestsOf('messages.updateDialogFiltersOrder')).toHaveLength(0);
});
