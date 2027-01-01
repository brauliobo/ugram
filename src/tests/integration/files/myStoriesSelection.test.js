import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {addStory} from '../../telegramApi/world/extras';

it('selects an own story in My Stories and deletes it using story permissions', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  addStory(server.world, alice.id, {id: 10, out: true, pinned: true, caption: 'Pinned story'});
  const {user} = await boot({server, accounts: [alice]});

  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'My Stories');
  await user.see('[data-testid="my-stories-tab"][data-ready="true"]');
  await user.see('[data-testid="my-story-10"]');

  await user.click('[data-testid="my-stories-menu"]');
  await user.click('[data-testid="my-stories-select"]');

  await user.see('[data-testid="my-stories-selected-count"]', '1 story');
  const pinBtn = await user.see('[data-testid="my-stories-pin"]');
  const deleteBtn = await user.see('[data-testid="my-stories-delete"]');
  expect(pinBtn.disabled).toBe(false);
  expect(deleteBtn.disabled).toBe(false);

  await user.click('[data-testid="my-stories-delete"]');
  await user.click('.popup-confirmation button', 'Delete');

  const req = await server.request('stories.deleteStories');
  expect(req.params.id).toEqual([10]);
  await user.see('[data-testid="my-stories-empty"]');
});
