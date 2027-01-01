import {chatWithBob} from '../chat';
import {setDialogFilter} from '../../telegramApi/world/chatlist';

it('shows and hides colored folder tags on matching chats', async() => {
  const {server, user, alice} = await chatWithBob((world, alice, bob) => {
    alice.premium = true;
    world.addContact(alice, bob);
    setDialogFilter(world, alice.id, 2, {title: 'Work', color: 3, pFlags: {contacts: true}}, {notify: false});
  });
  await user.see('.chatlist-chat', 'Bob');
  await user.contextMenu('#folders-tabs .menu-horizontal-div-item[data-filter-id="0"]');
  await user.click('.btn-menu.active .btn-menu-item', 'Edit folders');
  await user.click('[data-testid="folder-tags"]');
  await user.see('.chatlist-chat .dialog-folder-tag', 'Work');
  expect((await server.request('messages.toggleDialogFilterTags')).params.enabled).toBe(true);
  await user.click('[data-testid="chat-folder-2"] .folder-category-button');
  await user.click('[aria-label="Folder tag color 1"]');
  await user.click('[data-testid="edit-folder-save"]');
  await user.gone('[data-testid="edit-folder-tab"]');
  expect((await server.request('messages.updateDialogFilter')).params.filter.color).toBe(0);
  await user.click('[data-testid="folder-tags"]:not([disabled])');
  await user.gone('.chatlist-chat .dialog-folder-tag');
  expect(server.world.account(alice.id).filterTagsEnabled).toBe(false);
});
