import {aliceWithContacts, openDialog} from './setup';
import {rights} from '../../telegramApi/world/groups';

it('opens bot admin permissions when channels.getParticipant returns USER_NOT_PARTICIPANT', async() => {
  const {server, user, hall, bot} =
    await aliceWithContacts((world, {alice, bob}) => {
      const hall = world.addChat('supergroup', {title: 'Town hall', creator: alice, members: [bob]});
      const bot = world.addUser({firstName: 'HelperBot', username: 'helper_bot', bot: true});
      bot.botGroupAdminRights = rights('chatAdminRights', ['delete_messages']);
      world.send(bob.id, hall.peer, {text: 'Hello town hall'});
      world.send(bot.id, {_: 'peerUser', user_id: alice.id}, {text: 'Ready to moderate'});
      return {hall, bot};
    });

  await openDialog(user, 'HelperBot');
  await user.click('.chat.active .chat-utils .btn-menu-toggle:not(.hide)');
  await user.click('.btn-menu.active .btn-menu-item', 'Add to Group');
  await user.see('[data-testid="pick-user-popup"]');
  await user.click('[data-testid="pick-user-popup"] .chatlist-chat', 'Town hall');
  const getParticipantReq = await server.request(
    'channels.getParticipant',
    (params) => params.channel.channel_id === hall.id && params.participant.user_id === bot.id
  );
  expect(getParticipantReq.error?.type).toBe('USER_NOT_PARTICIPANT');
  await user.see('[data-testid="user-permissions-tab"][data-ready="true"]');
  await user.see('.user-permissions-peer-card', 'HelperBot');
});
