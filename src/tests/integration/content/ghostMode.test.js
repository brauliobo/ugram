import {chatWithBob, openChat, peerUser, send} from '../chat';
import {dismissToast, toggleCheckbox} from '../settings/helpers';
import {closePrivacy, openPrivacy} from './privacy';

it('keeps reads and presence private and hides matching messages locally', async() => {
  const {user, server, alice, bob} = await chatWithBob((world, alice, bob) => {
    world.send(bob.id, peerUser(alice), {text: 'Promo code'});
  });
  await user.see('.chatlist-chat', 'Bob');
  await openPrivacy(user);
  for(const key of ['read-receipts', 'online']) {
    const selector = `[data-testid="ugram-ghost-hide-${key}"]`;
    expect((await user.see(selector)).checked).toBe(false);
    await user.click(selector);
  }
  await toggleCheckbox(user, '[data-testid="ugram-filters-enabled"]', true);
  const input = '[data-testid="ugram-filter-rule-input"]';
  await user.type(input, '(');
  await user.click('[data-testid="ugram-filter-add"]');
  await dismissToast(user);
  expect(document.querySelector('.privacy-filter-rule-actions')).toBeNull();
  await user.type(input, '^promo');
  await user.click('[data-testid="ugram-filter-add"]');
  await user.see('.privacy-filter-rule-actions input:checked');
  await closePrivacy(user);

  const start = server.requests.length;
  window.dispatchEvent(new Event('blur'));
  await server.request('account.updateStatus', (p) => p.offline);
  window.dispatchEvent(new Event('focus'));
  await openChat(user, 'Bob');
  await user.see('.bubble.is-in.is-ugram-shadow-hidden', 'Promo code');
  await user.see('.bubble.is-in:not(.is-ugram-shadow-hidden)', 'Hello Alice');
  await server.device(bob).send(alice, 'PROMO today');
  await user.see('.bubble.is-in.is-ugram-shadow-hidden', 'PROMO today');
  await send(user, 'Thanks');
  await user.see('.bubble.is-out.is-sent', 'Thanks');

  const statuses = server.requests.slice(start).filter(({method}) => method === 'account.updateStatus');
  expect.soft(statuses.map(({params}) => params.offline)).toEqual([true, true]);
  expect.soft(server.requestsOf('messages.readHistory')).toHaveLength(0);
  expect.soft(server.requestsOf('messages.deleteMessages')).toHaveLength(0);

  await openPrivacy(user);
  await user.click('.privacy-filter-rule-actions input:checked');
  await user.see('.bubble.is-in:not(.is-ugram-shadow-hidden)', 'PROMO today');
  await user.click('.privacy-filter-rule-actions input');
  await user.see('.bubble.is-in.is-ugram-shadow-hidden', 'PROMO today');
  await user.click('.privacy-filter-delete');
  await user.gone('.privacy-filter-rule-actions');
  await user.see('.bubble.is-in:not(.is-ugram-shadow-hidden)', 'Promo code');
});
