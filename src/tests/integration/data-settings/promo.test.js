import {chatWithBob} from '../chat';

it('dismisses the promoted channel above the chat list', async() => {
  let channel;
  const {server, user} = await chatWithBob((world, alice, bob) => {
    channel = world.addChannel({title: 'News Desk', creator: bob, username: 'newsdesk'});
    world.account(alice.id).promoData = {peer: channel.peer, psaType: 'news', psaMessage: 'Read the news'};
  });
  await user.see('[data-testid="promoted-chat"]', 'News Desk');
  await user.click('[data-testid="promoted-chat"] + .sidebar-suggestion__close');
  const {params} = await server.request('help.hidePromoData');
  expect(params.peer.channel_id).toBe(channel.id);
  await user.gone('[data-testid="promoted-chat"]');
});
