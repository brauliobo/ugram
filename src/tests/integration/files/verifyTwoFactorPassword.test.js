import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {twoStepPassword} from '../../telegramApi/world/srp';

it('verifies two-step password before transferring group ownership and leaving', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  alice.password = twoStepPassword('correct horse', {hint: 'four horses'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const club = server.world.addGroup({title: 'Club', creator: alice, members: [bob]});
  const {user} = await boot({server, accounts: [alice]});

  await user.see('.chatlist-chat', 'Club');
  await user.contextMenu('.chatlist-chat', 'Club');
  await user.click('.btn-menu.active .btn-menu-item', 'Delete Group');
  await user.click('[data-testid="delete-dialog-popup"] button', 'Delete group');
  await user.click('.popup-forward .chatlist-chat', 'Bob');
  await user.click('.popup-confirmation button', 'Transfer ownership');

  await user.see('[data-testid="password-popup"]');
  await user.type('[data-testid="password-popup-input"]', 'correct horse');
  await user.click('[data-testid="password-popup-confirm"]');
  await user.gone('[data-testid="password-popup"]');

  const editCreator = await server.request('messages.editChatCreator');
  expect(editCreator.params.user_id.user_id).toBe(bob.id);
  const leaveReq = await server.request('messages.deleteChatUser');
  expect(leaveReq.params.chat_id).toBe(club.id);
  expect(club.creatorId).toBe(bob.id);
});
