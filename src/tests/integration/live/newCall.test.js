import {CALL, openCallsTab, press, withBob} from './call';

test('Alice has no recent calls and starts one by picking a contact', async() => {
  const {user, bobPhone} = await withBob((world, alice, bob) => world.addContact(alice, bob));

  await openCallsTab(user);
  await user.see('[data-testid="calls-empty"]', 'No recent calls');
  await user.click('[data-testid="create-new-call"]', 'Create New Call');
  await user.click('.popup-forward .chatlist-chat', 'Bob');
  await user.see(`${CALL} .call-title`, 'Bob');
  await bobPhone.incoming();
  await press(user, 'End');
  await user.gone(CALL);
});
