import {chatWithBob} from '../chat';
import {addDialogFilter} from '../../telegramApi/world/others';

it('adds a chat to a folder from the dialog context menu resolving peers server-side', async() => {
  const {server, user, bob} = await chatWithBob((world, alice) => {
    addDialogFilter(world, alice.id, {id: 2, title: 'Work'});
  });

  await user.contextMenu('.chatlist-chat', 'Bob');
  const addFolderBtn = await user.see('.btn-menu.active .btn-menu-item', 'Add to Folder');
  addFolderBtn.dispatchEvent(new MouseEvent('mouseenter'));
  await user.click('.add-to-folder__item');

  const req = await server.request('messages.updateDialogFilter');
  expect(req.params.id).toBe(2);
  expect(req.params.filter.include_peers.some((p) => p.user_id === bob.id)).toBe(true);
});
