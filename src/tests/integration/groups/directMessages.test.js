import {aliceWithContacts, closeSidebarTab, openDialog, openEditModal, SHARED_MEDIA_TAB} from './setup';

it('enables a channel inbox and shows the setting after reopening', async() => {
  const {server, user, news} = await aliceWithContacts((world, {alice}) => ({
    news: world.addChannel({title: 'Daily news', creator: alice})
  }));
  await openDialog(user, 'Daily news');
  await openEditModal(user);
  await user.see('[data-testid="edit-peer-direct-messages-value"]', 'Off');
  await user.click('[data-testid="edit-peer-direct-messages"]');
  await user.click('[data-testid="direct-messages-toggle"]');
  await user.see('[data-testid="direct-messages-price-section"]');
  await user.click('[data-testid="direct-messages-save"]:not(.hide)');
  await user.gone('[data-testid="direct-messages-tab"]');
  const save = await server.request('channels.updatePaidMessagesPrice');
  expect(save.params).toMatchObject({channel: {channel_id: news.id}, pFlags: {broadcast_messages_allowed: true}});
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');
  await openEditModal(user);
  await user.see('[data-testid="edit-peer-direct-messages-value"]', 'On');
});
