import {chatWithBob, openChat, send} from '../chat';

it('exposes history storages, storage messages and dialog lists through host.history', async() => {
  const {user, bob, host} = await chatWithBob();

  const storagesRef = host.history.peekStorages();
  const dialogListsRef = host.history.peekDialogLists();
  expect(storagesRef).toBeTruthy();
  expect(dialogListsRef).toBeTruthy();

  const storageEvents = [];
  const unsubStorages = host.history.subscribeStorages((event) => storageEvents.push(event));
  const unsubDialogs = host.history.subscribeDialogLists(() => {});

  await openChat(user, 'Bob');
  await user.see('.bubble .translatable-message', 'Hello Alice');

  const storageKey = host.history.peekStorageKey(bob.id);
  expect(storageKey).toBeTruthy();
  expect(host.history.peekStorages()).toBe(storagesRef);
  expect(host.history.peekDialogLists()).toBe(dialogListsRef);
  expect(host.history.peekMessageFromStorage(storageKey, 1)?.message).toBe('Hello Alice');
  expect(host.history.peekStorageMessages(storageKey)?.['1']?.message).toBe('Hello Alice');
  expect(storageEvents.length).toBeGreaterThan(0);

  await send(user, 'History reply');
  await user.see('.bubble.is-out .translatable-message', 'History reply');
  const msgs = host.history.peekStorageMessages(storageKey);
  expect(Object.values(msgs).some((m) => m.message === 'History reply')).toBe(true);

  host.history.toggleKeySubscription(storageKey, true);
  host.history.toggleKeySubscription(storageKey, false);
  unsubStorages();
  unsubDialogs();
});
