import {chatWithBob, openChat, send} from '../chat';
import {texts} from '../user';
import {deleteEphemeral, editEphemeral, sendEphemeral} from '../../telegramApi/world/ephemeral';

it('M20: keeps private bot commands and answers out of public group history', async() => {
  let group, bot;
  const {server, user, alice} = await chatWithBob((world, alice, bob) => {
    bot = world.addUser({
      firstName: 'Guide', username: 'guidebot', bot: true,
      botInfo: {commands: [{_: 'botCommand', pFlags: {ephemeral: true}, command: 'plan', description: 'Plan a trip'}]}
    });
    const other = world.addUser({firstName: 'Scout', username: 'scoutbot', bot: true, botInfo: bot.botInfo});
    group = world.addSupergroup({title: 'Walkers', creator: alice, members: [bob, bot, other]});
    world.send(bob.id, group.peer, {text: 'Welcome'});
  });
  const {world} = server;
  await openChat(user, 'Walkers');
  await user.type('.input-message-input[data-peer-id]', '/plan');
  await user.see('.commands-helper-list-element-ephemeral');
  await user.click('.btn-send');
  await user.see('.toast', 'Add @username to choose which bot should receive this command.');
  await user.gone('.toast.is-visible');
  expect(server.requestsOf('ephemeral.sendMessage')).toHaveLength(0);
  await send(user, '/plan@guidebot');
  const command = await server.request('ephemeral.sendMessage');
  expect(command.params.receiver_id.user_id).toBe(bot.id);
  expect(command.params.message).toBe('/plan@guidebot');
  await user.see('.bubble.is-out .ephemeral-badge', 'Only visible to');
  await user.contextMenu('.bubble.is-ephemeral .message', '/plan@guidebot');
  await user.click('.chat-contextmenu.active .btn-menu-item', 'Edit');
  await user.see('.input-message-input[data-peer-id]', '/plan@guidebot');
  await send(user, '/plan@guidebot lake');
  await user.see('.bubble.is-out.is-ephemeral', '/plan@guidebot lake');
  const edit = await server.request('ephemeral.editMessage');
  expect(edit.params).toMatchObject({receiver_id: {user_id: bot.id}, message: '/plan@guidebot lake'});
  expect(server.requestsOf('messages.editMessage')).toHaveLength(0);
  const answer = (text, fields) => sendEphemeral(world, alice.id, group.peer, bot.id, alice.id, text, fields).message;
  const first = answer('Lake path');
  const second = answer('Open map', {reply_markup: {
    _: 'replyInlineMarkup',
    rows: [{_: 'keyboardButtonRow', buttons: [
      {_: 'keyboardButtonCallback', pFlags: {}, text: 'Show', data: new Uint8Array([9])}
    ]}]
  }});
  await user.see('.bubble.is-in .ephemeral-badge', 'Only visible to you');
  await user.see('.bubble.is-ephemeral', 'Open map');
  expect(texts('.bubble.is-ephemeral')).toEqual([
    expect.stringContaining('/plan@guidebot'), expect.stringContaining('Lake path'), expect.stringContaining('Open map')
  ]);
  world.botCallbackAnswers = ({data}) => ({
    _: 'messages.botCallbackAnswer', pFlags: {}, cache_time: 0, message: 'Map ' + data[0]
  });
  await user.click('.reply-markup-button', 'Show');
  await user.see('.toast', 'Map 9');
  await user.gone('.toast.is-visible');
  expect((await server.request('ephemeral.getCallbackAnswer')).params.id).toBe(second.id);
  editEphemeral(world, alice.id, group.peer, first.id, 'Hill path');
  await user.see('.bubble.is-ephemeral', 'Hill path');
  deleteEphemeral(world, alice.id, group.peer, first.id);
  await user.gone('.bubble', 'Hill path');
  await user.contextMenu('.bubble.is-ephemeral .message', 'Open map');
  await user.click('.chat-contextmenu.active .btn-menu-item', 'Delete');
  await user.click('.popup-delete-chat button', 'Delete');
  await user.gone('.bubble', 'Open map');
  expect((await server.request('ephemeral.deleteMessage')).params.id).toBe(second.id);
  expect(server.requestsOf('messages.sendMessage')).toHaveLength(0);
  expect(texts('.bubble.is-ephemeral')).toEqual([expect.stringContaining('/plan@guidebot')]);
  await user.see('.bubble.is-in', 'Welcome');
});
