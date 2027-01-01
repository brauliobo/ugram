import {chatWithBob} from '../chat';
import {openSettings} from '../settings/helpers';

it('opens the volunteer support chat after confirming Ask a Question', async() => {
  const {server, user} = await chatWithBob((world) => {
    world.addUser({firstName: 'Support', phone: '15550100003', support: true});
  });
  await openSettings(user);
  await user.click('[data-testid=settings-row-support]');
  await user.see('.popup-confirmation', 'volunteers');
  expect(server.requestsOf('help.getSupport')).toHaveLength(0);
  await user.click('.popup-confirmation .popup-button', 'Ask a Question');
  await server.request('help.getSupport');
  await user.see('.chat.active .topbar', 'Support');
});
