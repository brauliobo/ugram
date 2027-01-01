import {chatWithBob} from '../chat';
import {openSettings} from '../settings/helpers';

it('reports Premium screen views and plan selections without chat or profile data', async() => {
  const {user, server} = await chatWithBob();
  await openSettings(user);
  await user.click('[data-testid=settings-row-premium]');
  await user.see('[data-testid=settings-premium-plan-12]', '$29.99');
  const view = await server.request('help.saveAppLog');
  expect(view.params.events[0].type).toBe('premium.promo_screen_show');
  await user.click('[data-testid=settings-premium-plan-12]');
  const accepted = await server.request('help.saveAppLog', ({events}) => events[0].type === 'premium.promo_screen_accept');
  expect(accepted.params.events[0].data).toEqual({_: 'jsonNull'});
});
