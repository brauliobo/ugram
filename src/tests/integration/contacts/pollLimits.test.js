import {boot} from '../app';
import {openChat} from '../chat';
import {TelegramServer} from '../../telegramApi/server';

it('enforces poll answer and caption limits from session limits', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const group = world.addSupergroup({title: 'Poll Room', creator: alice, members: [bob]});
  world.send(bob.id, group.peer, {text: 'Let us vote'});
  world.appConfig = {
    caption_length_limit_default: 512,
    poll_answers_max: 2
  };

  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Poll Room');
  await user.click('.chat.active .attach-file');
  await user.see('.btn-menu.active .btn-menu-item', 'Poll');
  await user.click('.btn-menu.active .btn-menu-item', 'Poll');
  await user.see('[data-testid="create-poll-popup"]');
  await user.see('.create-poll__body', '0/512');
  await user.see('.create-poll__caption', '2 more options');

  await user.type('[data-testid="create-poll-option-0"]', 'Alpha');
  await user.type('[data-testid="create-poll-option-1"]', 'Beta');
  await user.see('.create-poll__caption', 'maximum amount of options');
  await user.gone('[data-testid="create-poll-option-2"]');
});
