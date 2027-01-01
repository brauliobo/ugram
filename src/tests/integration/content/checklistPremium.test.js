import {boot} from '../app';
import {openChat} from '../chat';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';

it('M17b: prompts for Premium when a free user tries to create or tick a checklist', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  bob.premium = true;

  const team = server.world.addGroup({title: 'Team', creator: alice, members: [bob]});
  server.world.send(bob.id, team.peer, {text: 'Ready'});
  server.world.send(bob.id, team.peer, {
    media: {
      _: 'messageMediaToDo',
      pFlags: {},
      todo: {
        _: 'todoList',
        pFlags: {others_can_complete: true},
        title: {_: 'textWithEntities', text: 'Shared Tasks', entities: []},
        list: [{_: 'todoItem', id: 1, title: {_: 'textWithEntities', text: 'Check this', entities: []}}]
      },
      completions: []
    }
  });

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Team');

  // 1. Ticking a group checklist without Premium opens PopupPremium without sending RPC.
  const checklistBubble = () => all('.bubble').find((el) => el.textContent.includes('Shared Tasks'));
  await until(server, 'Shared Tasks rendered', checklistBubble);
  checklistBubble().querySelector('[data-checklist-item-id="1"]').click();
  await user.see('.popup-premium');
  await user.click('.popup-premium .popup-close');
  await user.gone('.popup-premium');

  // 2. Trying Attach -> Checklist without Premium opens PopupPremium.
  await user.click('.attach-file');
  await user.click('.btn-menu.active .btn-menu-item', 'Checklist');
  await user.see('.popup-premium');
  expect(server.requestsOf('messages.toggleTodoCompleted')).toHaveLength(0);
});
