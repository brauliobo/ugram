import {boot} from './app';
import {openChat} from './chat';
import {all} from './user';
import {TelegramServer} from '../telegramApi/server';

it('shows the forwarded header when a channel forwards its own earlier post', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const channel = server.world.addChannel({title: 'News', creator: alice});
  const {message: earlier} = server.world.send(alice.id, channel.peer, {text: 'Earlier post'});
  server.world.send(alice.id, channel.peer, {
    text: 'Forwarded post',
    fwdFrom: {
      _: 'messageFwdHeader',
      pFlags: {},
      from_id: channel.peer,
      channel_post: earlier.id,
      date: earlier.date
    }
  });

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'News');

  await user.see('.bubble .translatable-message', 'Earlier post');
  await user.see('.bubble .translatable-message', 'Forwarded post');
  expect(all('.bubble.forwarded .has-forwarded-header', 'News')).toHaveLength(1);
});
