import {chatWithBob, openChat} from '../chat';

it('tracks open tab state and chat peer ids through host.tabs', async() => {
  const {user, bob} = await chatWithBob();
  const {default: host, HOST_EVENTS} = await import('@/host');

  const updated = new Promise((resolve) => {
    const off = host.events.on(HOST_EVENTS.NOTIFICATION_COUNT_UPDATE, () => {
      const states = host.tabs.peekAllStates();
      if(states.some((tab) => tab.chatPeerIds?.includes(bob.id))) {
        off();
        resolve(states);
      }
    });
  });

  await openChat(user, 'Bob');
  const states = await updated;

  expect(host.tabs.peekOpenCount()).toBe(1);
  expect(host.tabs.peekHasOpenFor(1)).toBe(true);
  expect(host.tabs.peekHasOpenFor(2)).toBe(false);
  expect(host.tabs.peekState().chatPeerIds).toEqual([bob.id]);
  expect(states).toHaveLength(1);
  expect(states[0].chatPeerIds).toEqual([bob.id]);
  expect(host.tabs.consumePendingShare()).toBeUndefined();
});
