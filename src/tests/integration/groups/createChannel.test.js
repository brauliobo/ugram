import {texts} from '../user';
import {aliceWithContacts, pickMembers, startNewChat} from './setup';

it('creates a channel, adds subscribers and offers a link to whoever refuses invitations', async() => {
  const {server, user, bob, carol, dave} = await aliceWithContacts((world, {dave}) => {
    dave.refusesInvites = true;
  });

  await startNewChat(user, 'New Channel');
  await user.type('[data-testid="new-channel-name"]', '');
  await user.gone('[data-testid="new-channel-next"]');
  await user.type('[data-testid="new-channel-name"]', 'Recipes');
  await user.type('[data-testid="new-channel-description"]', 'What we cook');
  server.failNext('channels.createChannel', 'CHAT_TITLE_EMPTY');
  await user.click('[data-testid="new-channel-next"]');
  await user.see('[data-testid="new-channel-error"]');
  await user.click('[data-testid="new-channel-next"]');
  await user.see('.chat-info .peer-title', 'Recipes');

  await pickMembers(user, 'Bob', 'Carol', 'Dave');
  await user.click('.popup-add-members button', 'Add');
  await user.see('.popup .popup-add-members-subtitle', 'Dave');

  const [, request] = server.requestsOf('channels.createChannel');
  expect(request.params).toMatchObject({title: 'Recipes', about: 'What we cook', pFlags: {broadcast: true}});
  const [invite] = server.requestsOf('channels.inviteToChannel');
  expect(invite.params.users.map((input) => input.user_id)).toEqual([bob.id, carol.id, dave.id]);
  expect(texts('.chatlist-chat .user-title')).toContain('Recipes');

  await user.click('.popup .popup-footer button', 'Send');
  const link = await server.request('messages.sendMessage');
  expect(link.params.peer.user_id).toBe(dave.id);
  expect(link.params.message).toMatch(/^https:\/\/t\.me\/\+/);

});
