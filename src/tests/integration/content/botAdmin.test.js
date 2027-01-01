import {chatWithBob, openChat, peerUser} from '../chat';

it('M21: preselects only the group rights requested by the bot link', async() => {
  let hall, bot;
  const {user, server} = await chatWithBob((world, alice, bob) => {
    hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]});
    bot = world.addUser({firstName: 'Guide', username: 'guidebot', bot: true});
    const text = 'https://t.me/guidebot?startgroup=tour&admin=delete_messages+pin_messages';
    world.send(bob.id, peerUser(alice), {text, entities: [{_: 'messageEntityUrl', offset: 0, length: text.length}]});
  });
  await openChat(user, 'Bob');
  await user.click('.bubble a', 'guidebot');
  await user.click('[data-testid="pick-user-popup"] .chatlist-chat', 'Town hall');
  await user.see('[data-testid="user-permissions-tab"][data-ready="true"]');
  await user.see('.user-permissions-peer-card', 'Guide');
  expect((await user.see('[data-testid="user-permissions-field-deleteMessages"] input')).checked).toBe(true);
  expect((await user.see('[data-testid="user-permissions-field-pinMessages"] input')).checked).toBe(true);
  expect((await user.see('[data-testid="user-permissions-field-addAdmins"] input')).checked).toBe(false);
  await user.click('[data-testid="user-permissions-save"]');
  await user.click('.popup-confirmation .popup-button.primary', 'Add');
  const {params} = await server.request('channels.editAdmin');
  expect(params.channel.channel_id).toBe(hall.id);
  expect(params.user_id.user_id).toBe(bot.id);
  expect(params.admin_rights.pFlags).toMatchObject({delete_messages: true, pin_messages: true});
  expect((await server.request('messages.startBot')).params.start_param).toBe('tour');
  await user.gone('[data-testid="user-permissions-tab"]');
});
