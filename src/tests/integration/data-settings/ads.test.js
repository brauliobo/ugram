import {boot} from '../app';
import {openChat} from '../chat';
import {closeSettings, openSettings} from '../settings/helpers';
import {TelegramServer} from '../../telegramApi/server';

it('turns off personal ads with Premium and channel ads as an eligible owner', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001', premium: true});
  alice.sponsoredEnabled = true;
  const channel = world.addChannel({title: 'News Desk', creator: alice});
  channel.level = 20;
  world.send(alice.id, channel.peer, {text: 'Welcome'});
  const {user} = await boot({server, accounts: [alice]});
  await openSettings(user);
  await user.click('[data-testid="disable-ads"][aria-checked="false"]');
  expect((await server.request('account.toggleSponsoredMessages')).params.enabled).toBe(false);
  await user.see('[data-testid="disable-ads"][aria-checked="true"]');
  await closeSettings(user);
  await openChat(user, 'News Desk');
  await user.click('.chat-info');
  await user.click('[data-testid="peer-profile-modal-edit"]');
  await user.click('[data-testid="edit-peer-modal"] [data-testid="disable-ads"]');
  const {params} = await server.request('channels.restrictSponsoredMessages');
  expect(params.channel.channel_id).toBe(channel.id);
  expect(params.restricted).toBe(true);
  await user.see('[data-testid="edit-peer-modal"] [data-testid="disable-ads"][aria-checked="true"]');
});
