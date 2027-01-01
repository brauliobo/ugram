import {openCallsTab, pastCall, withBob} from './call';
import {all} from '../user';

const ROW = '[data-testid="call-row"]';
const MORE = '[data-testid="calls-load-more"]';

test('Alice retries a call history that failed to load and pages through it', async() => {
  const {server, user} = await withBob((world, alice, bob) => {
    for(let duration = 1; duration <= 25; ++duration) {
      pastCall(world, bob, alice, {duration});
    }
  });
  const heldSearch = server.hold('messages.search');
  server.failNext('messages.search', 'SEARCH_QUERY_EMPTY');

  await openCallsTab(user);
  await user.see('[data-testid="calls-loading"]', 'Loading recent calls');
  heldSearch.release();
  await user.click('[data-testid="calls-error"] button', 'Try again');
  await user.see(ROW, '(25 sec)');
  expect(all(ROW)).toHaveLength(20);

  await user.click(MORE, 'Load more calls');
  await user.see(ROW, '(1 sec)');
  expect(all(ROW)).toHaveLength(25);

  await user.click(MORE, 'Load more calls');
  await user.gone(MORE);
});
