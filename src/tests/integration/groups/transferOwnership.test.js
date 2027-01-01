import {aliceWithContacts} from './setup';
import {twoStepPassword} from '../../telegramApi/world/srp';

it('keeps the owner in the group until a permitted transfer succeeds with the right password', async() => {
  const {server, user, alice, bob, hall} = await aliceWithContacts((world, {alice, bob}) => {
    alice.password = twoStepPassword('four horses');
    const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]});
    world.send(alice.id, hall.peer, {text: 'Welcome'});
    return {hall};
  });

  await user.contextMenu('.chatlist-chat', 'Town hall');
  await user.click('.btn-menu.active .btn-menu-item.danger');
  await user.click('[data-testid="delete-dialog-popup"] button.danger');
  await user.click('[data-testid="pick-user-popup"] .chatlist-chat', 'Bob');
  await user.click('.popup-confirmation button', 'Transfer ownership');

  const submit = async(password) => {
    await user.type('[data-testid="password-popup-input"]', password);
    await user.click('[data-testid="password-popup-confirm"]:not([disabled])');
  };
  await user.see('[data-testid="password-popup"]');
  const refresh = server.hold('account.getPassword');
  await submit('wrong password');
  await refresh.next();
  expect(document.querySelector('[data-testid="password-popup-confirm"]').disabled).toBe(true);
  refresh.release();
  await user.see('[data-testid="password-popup"]', 'Incorrect password');
  for(const error of ['PASSWORD_MISSING', 'PASSWORD_TOO_FRESH_60', 'SESSION_TOO_FRESH_60']) {
    server.failNext('messages.editChatCreator', error);
    await submit('four horses');
    await user.see('[data-testid="password-popup"]', 'An error occurred');
    expect(server.requestsOf('messages.editChatCreator').at(-1).error.type).toBe(error);
    expect(server.requestsOf('channels.leaveChannel')).toHaveLength(0);
    expect(hall.creatorId).toBe(alice.id);
    await user.see('.chatlist-chat', 'Town hall');
  }

  await submit('four horses');
  await user.gone('[data-testid="password-popup"]');
  await user.gone('.chatlist-chat', 'Town hall');
  const transfer = server.requestsOf('messages.editChatCreator').at(-1);
  expect(transfer.params).toMatchObject({peer: {channel_id: hall.id}, user_id: {user_id: bob.id}});
  expect(hall.creatorId).toBe(bob.id);
  expect(server.requestsOf('channels.leaveChannel')).toHaveLength(1);
});
