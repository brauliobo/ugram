import {chatWithBob} from '../chat';

it('persists settings through host.state, notifies subscribers, and keeps mirror object identity', async() => {
  const {user} = await chatWithBob();
  const {default: host} = await import('@/host');

  await user.see('.chatlist-chat .dialog-subtitle', 'Hello Alice');
  await user.see('.chatlist-chat .dialog-subtitle', 'Hello Alice');
  const stateRef = host.state.peek();
  expect(stateRef).toBeTruthy();
  expect(host.state.peekCommonSettings()).toBeTruthy();

  const seenPaths = [];
  let unsubState;
  const stateUpdated = new Promise((resolve) => {
    unsubState = host.state.subscribe(({paths}) => {
      seenPaths.push(...paths);
      if(stateRef.settings?.ugram?.ghostMode?.hideOnline === true) {
        resolve();
      }
    });
  });

  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-privacy"]');
  await user.see('[data-testid="ugram-ghost-hide-online"]');
  await user.click('[data-testid="ugram-ghost-hide-online"]');

  await stateUpdated;
  expect(host.state.peek()).toBe(stateRef);
  expect(stateRef.settings?.ugram?.ghostMode?.hideOnline).toBe(true);
  expect((await host.state.get()).settings?.ugram?.ghostMode?.hideOnline).toBe(true);
  expect(seenPaths.length).toBeGreaterThan(0);

  const commonSeen = [];
  const unsubCommon = host.state.subscribeCommonSettings(({value}) => commonSeen.push(value));
  await host.state.loadCurrentAccount();
  expect(commonSeen.at(-1)).toBeTruthy();

  await host.state.push('keepSignedIn', false);
  expect((await host.state.get()).keepSignedIn).toBe(false);

  unsubState();
  unsubCommon();
});
