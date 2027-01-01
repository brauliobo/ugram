import {aliceWithContacts, pickMembers, startNewChat} from './setup';
import {texts} from '../user';

it('creates a group, retries after an error and offers a link to whoever refuses invitations', async() => {
  const {server, user, bob, carol, dave} = await aliceWithContacts((world, {dave}) => {
    dave.refusesInvites = true;
  });

  await startNewChat(user, 'New Group');
  await pickMembers(user, 'Bob', 'Carol', 'Dave');
  await user.see('[data-testid="new-group-member"]', 'Carol');
  // The app suggests a name made of the members; the user replaces it.
  const name = await user.see('[data-testid="new-group-name"]:not(.is-empty)');
  expect(name.value).toBe('Alice & Bob, Carol, Dave');

  await user.type('[data-testid="new-group-name"]', '');
  await user.gone('[data-testid="new-group-next"]');
  await user.type('[data-testid="new-group-name"]', 'Book club');

  server.failNext('messages.createChat', 'CHAT_INVALID');
  await user.click('[data-testid="new-group-next"]');
  await user.see('[data-testid="new-group-error"]');
  await user.click('[data-testid="new-group-next"]');

  await user.see('.chat-info .peer-title', 'Book club');
  // Dave refused, so the group has Alice, Bob and Carol.
  await user.see('.chat-info', '3 members');
  await user.see('.chatlist-chat .dialog-subtitle', 'You created the group');
  const [, request] = server.requestsOf('messages.createChat');
  expect(request.params.title).toBe('Book club');
  expect(request.params.users.map((input) => input.user_id)).toEqual([bob.id, carol.id, dave.id]);

  await user.see('.popup .popup-add-members-subtitle', 'Dave');
  await user.click('.popup .popup-footer button', 'Send');
  const invite = await server.request('messages.sendMessage');
  expect(invite.params.peer.user_id).toBe(dave.id);
  expect(invite.params.message).toMatch(/^https:\/\/t\.me\/\+/);
  expect(texts('.chatlist-chat .user-title')).toContain('Book club');
});
