import {aliceWithContacts, closeSidebarTab, openDialog, openEditModal, SHARED_MEDIA_TAB} from './setup';

it('sets a channel inbox price and clears it when disabling direct messages', async() => {
  const {server, user, news} = await aliceWithContacts((world, {alice}) => ({
    news: world.addChannel({title: 'Daily news', creator: alice})
  }));
  const saveAndReopen = async(label, stars, enabled) => {
    await user.click('[data-testid="direct-messages-save"]:not(.hide)');
    await user.gone('[data-testid="direct-messages-tab"]');
    const {params} = server.requestsOf('channels.updatePaidMessagesPrice').at(-1);
    expect(params.channel.channel_id).toBe(news.id);
    expect(!!params.pFlags?.broadcast_messages_allowed).toBe(enabled);
    expect(Number(params.send_paid_messages_stars)).toBe(stars);
    await closeSidebarTab(user, SHARED_MEDIA_TAB);
    await user.gone('body.is-right-column-shown');
    await openEditModal(user);
    await user.see('[data-testid="edit-peer-direct-messages-value"]', label);
  };
  await openDialog(user, 'Daily news');
  await openEditModal(user);
  await user.see('[data-testid="edit-peer-direct-messages-value"]', 'Off');
  await user.click('[data-testid="edit-peer-direct-messages"]');
  await user.click('[data-testid="direct-messages-toggle"]');
  await user.see('[data-testid="direct-messages-price-section"]');
  await saveAndReopen('On', 0, true);
  await user.click('[data-testid="edit-peer-direct-messages"]');
  await user.type('[data-testid="direct-messages-stars-input"]', '25');
  await user.see('[data-testid="direct-messages-stars-value"]', '55');
  await saveAndReopen('★ 55', 55, true);
  await user.click('[data-testid="edit-peer-direct-messages"]');
  await user.see('[data-testid="direct-messages-stars-value"]', '55');
  await user.click('[data-testid="direct-messages-toggle"]');
  await saveAndReopen('Off', 0, false);
});
