import {notificationEnv} from './browser';
import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {settingsState} from '../../telegramApi/world/settings';
import {chooseSelectOption, dismissToast, expectErrorToast} from './helpers';

function dragResizeHandle(clientX) {
  const handle = document.querySelector('#column-left .sidebar-resize-handle-left');
  if(!handle) {
    throw new Error('Missing .sidebar-resize-handle-left');
  }
  handle.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, cancelable: true, clientX: 300, clientY: 200, button: 0}));
  document.body.dispatchEvent(new MouseEvent('mousemove', {bubbles: true, cancelable: true, clientX, clientY: 200}));
  document.body.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, cancelable: true, clientX, clientY: 200, button: 0}));
}

it('displays sidebar notices by priority, collapses and persists dismissals, handles frozen state and searches global posts', async() => {
  notificationEnv.reset();
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  alice.premium = true;
  const bob = world.addUser({firstName: 'Bob', username: 'bob_friend', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', username: 'carol_friend', phone: '15550100003'});
  world.addUser({firstName: 'Spam Info Bot', username: 'SpamBot', bot: true});
  world.addContact(alice, bob);
  world.addContact(alice, carol);

  world.send(carol.id, peerUser(alice), {text: 'Hi Alice'});
  const news = world.addChannel({title: 'Tech News', creator: bob, username: 'technews', members: [alice, bob]});
  for(let i = 1; i <= 32; i++) {
    world.send(bob.id, news.peer, {text: `Release update #${String(i).padStart(2, '0')}`});
  }

  const today = new Date();
  const aliceState = settingsState(world, alice.id);
  aliceState.pendingSuggestions = ['BIRTHDAY_SETUP'];
  aliceState.contactBirthdays = [{
    _: 'contactBirthday',
    contact_id: bob.id,
    birthday: {_: 'birthday', pFlags: {}, day: today.getDate(), month: today.getMonth() + 1}
  }];

  const {user} = await boot({server, accounts: [alice]});

  // 1. Notifications suggestion leads over birthday notices when Notification permission is default;
  // dismissing reveals Birthday Contacts (collapses too), then reveals Birthday Setup.
  await user.see('[data-testid="pending-suggestion"]', 'Never miss a message');
  await user.click('.sidebar-suggestion__close');
  await dismissToast(user);

  await user.see('.birthday-suggestion', 'Bob');
  dragResizeHandle(40);
  await user.see('.birthday-suggestion-collapsed');
  await dismissToast(user);
  dragResizeHandle(320);
  await user.see('.birthday-suggestion', 'Bob');
  await user.click('.birthday-suggestion-close');
  const dismissContactsReq = await server.request('help.dismissSuggestion', (p) => p.suggestion === 'BIRTHDAY_CONTACTS_TODAY');
  expect(dismissContactsReq.params.suggestion).toBe('BIRTHDAY_CONTACTS_TODAY');
  await dismissToast(user);

  await user.see('.birthday-suggestion', 'Add your birthday');
  // Freezing the account takes precedence over other pending suggestions (here Birthday Setup).
  aliceState.appConfig = {
    freeze_since_date: world.now - 60,
    freeze_until_date: world.now + 86400,
    freeze_appeal_url: 'https://t.me/SpamBot'
  };
  world.publish(alice.id, {_: 'updateConfig'});
  await server.request('help.getAppConfig', () => aliceState.appConfig.freeze_since_date > 0);
  await user.see('[data-testid="pending-suggestion"]', 'Your account is frozen');
  aliceState.appConfig = {};
  world.publish(alice.id, {_: 'updateConfig'});
  await user.see('.birthday-suggestion', 'Add your birthday');
  await user.click('.birthday-suggestion-close');
  const dismissSetupReq = await server.request('help.dismissSuggestion', (p) => p.suggestion === 'BIRTHDAY_SETUP');
  expect(dismissSetupReq.params.suggestion).toBe('BIRTHDAY_SETUP');
  await user.gone('.birthday-suggestion');
  expect(aliceState.dismissedSuggestions).toEqual(expect.arrayContaining(['BIRTHDAY_CONTACTS_TODAY', 'BIRTHDAY_SETUP']));

  // 2. Server updateNewAuthorization shows New Authorization banner, collapses when sidebar shrinks, and confirms session.
  aliceState.authorizations.push({
    _: 'authorization',
    pFlags: {unconfirmed: true},
    hash: '9001',
    device_model: 'Firefox',
    platform: 'Linux',
    system_version: '',
    api_id: 1,
    app_name: 'Firefox',
    app_version: '1.0',
    date_created: world.now,
    date_active: world.now,
    ip: '192.0.2.9',
    country: 'UK',
    region: ''
  });
  world.publish(alice.id, {
    _: 'updateNewAuthorization',
    pFlags: {unconfirmed: true},
    hash: '9001',
    date: world.now,
    device: 'Firefox Linux',
    location: 'London'
  });
  await user.see('[data-testid="new-authorization"]', 'Firefox Linux, London');

  dragResizeHandle(40);
  await user.see('[data-testid="new-authorization-collapsed"]');
  dragResizeHandle(320);
  await user.see('[data-testid="new-authorization"]');

  await user.click('[data-testid="new-authorization"] button', 'Yes, it’s me');
  const confirmAuthReq = await server.request('account.changeAuthorizationSettings');
  expect(String(confirmAuthReq.params.hash)).toBe('9001');
  expect(confirmAuthReq.params.pFlags.confirmed).toBe(true);
  await user.gone('[data-testid="new-authorization"]');
  await dismissToast(user);

  // 3. Server updateConfig + help.getAppConfig freezes account: shows non-closable Frozen banner, collapsed form, popup, and FROZEN_METHOD_INVALID error.
  const appConfigCount = server.requestsOf('help.getAppConfig').length;
  aliceState.appConfig = {
    freeze_since_date: world.now - 60,
    freeze_until_date: world.now + 86400,
    freeze_appeal_url: 'https://t.me/SpamBot'
  };
  world.publish(alice.id, {_: 'updateConfig'});
  await server.request('help.getAppConfig', () => server.requestsOf('help.getAppConfig').length > appConfigCount);
  await user.see('[data-testid="pending-suggestion"]', 'Your account is frozen');
  expect(document.querySelector('.sidebar-suggestion__close')).toBeNull();

  dragResizeHandle(40);
  await user.see('[data-testid="pending-suggestion-collapsed"]');
  dragResizeHandle(320);
  await user.see('[data-testid="pending-suggestion"]');

  await user.click('[data-testid="pending-suggestion"]');
  await user.see('.popup-frozen');
  await user.click('.popup-frozen button');
  await user.gone('.popup-frozen');

  // Sending/mutating while frozen fails with documented FROZEN_METHOD_INVALID without crashing.
  await user.click('.chatlist-chat', 'Carol');
  await user.see('.chat.tabs-tab.active .topbar .peer-title', 'Carol');
  await user.click('.chat.tabs-tab.active .topbar .peer-title');
  await user.see('[data-testid="peer-profile-modal"]');
  await user.click('[data-testid="peer-profile-modal-edit"]');
  await user.see('[data-testid="edit-contact-modal"]');
  await user.click('[data-testid="edit-contact-birthday"]');
  await user.see('[data-testid="birthday-popup"]');
  await user.type('[data-testid="birthday-popup-day"]', '12');
  await chooseSelectOption(user, 'birthday-popup-month', '6');
  server.failNext('users.suggestBirthday', 'FROZEN_METHOD_INVALID');
  (await user.see('[data-testid="birthday-popup"] button[type="submit"]:not([disabled])')).click();
  await server.request('users.suggestBirthday');
  await expectErrorToast(user);

  // Unfreeze via updateConfig -> Frozen banner disappears, retrying suggestBirthday succeeds.
  aliceState.appConfig = {};
  world.publish(alice.id, {_: 'updateConfig'});
  await user.gone('[data-testid="pending-suggestion"]');

  (await user.see('[data-testid="birthday-popup"] button[type="submit"]:not([disabled])')).click();
  const suggestReq = await server.request('users.suggestBirthday', (_p, req) => !req.error);
  expect(suggestReq.params.id.user_id).toBe(carol.id);
  expect(suggestReq.params.birthday.day).toBe(12);
  await user.gone('[data-testid="birthday-popup"]');
  await user.click('[data-testid="edit-contact-modal-close"]');
  await user.gone('[data-testid="edit-contact-modal"]');

  // 4. Global Posts Search: flood quota check + paginated search across public channel posts + open result.
  const searchInput = await user.see('#column-left .input-search-input');
  searchInput.focus();
  await user.click('#search-container .menu-horizontal-div-item', 'Posts');
  await user.type('#column-left .input-search-input', 'Release update');
  const floodReq = await server.request('channels.checkSearchPostsFlood');
  expect(floodReq.params.query).toBe('Release update');
  const searchPage1 = await server.request('channels.searchPosts', (p) => (p.offset_rate || 0) === 0);
  expect(searchPage1.params.query).toBe('Release update');
  await user.see('[data-testid="global-posts-search"] .global-posts-results .chatlist-chat');
  expect(document.querySelectorAll('[data-testid="global-posts-search"] .global-posts-results .chatlist-chat').length).toBe(30);

  // Scroll the search container to bottom to trigger pagination (page 2: remaining 2 posts -> 32).
  const scrollable = document.querySelector('#search-container > .scrollable') || document.querySelector('#column-left .search-container .scrollable');
  Object.defineProperty(scrollable, 'clientHeight', {value: 400, configurable: true});
  Object.defineProperty(scrollable, 'scrollHeight', {value: 2000, configurable: true});
  scrollable.scrollTop = 1600;
  scrollable.dispatchEvent(new Event('scroll', {bubbles: true}));
  const searchPage2 = await server.request('channels.searchPosts', (p) => Number(p.offset_rate) === 30);
  expect(searchPage2.params.offset_rate).toBe(30);
  await user.see('[data-testid="global-posts-search"] .global-posts-results .chatlist-chat', 'Release update #01');
  expect(document.querySelectorAll('[data-testid="global-posts-search"] .global-posts-results .chatlist-chat').length).toBe(32);

  // Scrolling again after a short final page does not issue extra requests.
  scrollable.dispatchEvent(new Event('scroll', {bubbles: true}));

  await user.click('[data-testid="global-posts-search"] .global-posts-results .chatlist-chat', 'Release update #32');
  await user.see('.chat.tabs-tab.active .topbar .peer-title', 'Tech News');
  expect(server.requestsOf('channels.searchPosts')).toHaveLength(2);
}, 60_000);
