import {boot} from '../app';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';

/** Alice, logged in, with Bob, Carol and Dave in her contacts. `prepare` adds chats and history. */
export async function aliceWithContacts(prepare = () => {}) {
  const server = new TelegramServer();
  const {world} = server;
  const [alice, bob, carol, dave] = ['Alice', 'Bob', 'Carol', 'Dave']
  .map((firstName, i) => world.addUser({firstName, phone: `1555010000${i + 1}`}));
  [bob, carol, dave].forEach((user) => {
    world.addContact(alice, user);
    world.addContact(user, alice);
  });
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  const extra = prepare(world, {alice, bob, carol, dave});
  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat', 'Bob');
  return {server, world, user, alice, bob, carol, dave, ...extra};
}

/** The entry `text` of the new chat button of the chat list. */
export async function startNewChat(user, text) {
  await user.click('.btn-new-menu');
  await user.click('.btn-menu.active .btn-menu-item', text);
}

/** Ticks people in the member picker and goes on. */
export async function pickMembers(user, ...names) {
  for(const name of names) {
    await user.click('[data-testid="add-members-tab"] .peer-selector-row', name);
  }
  await user.click('[data-testid="add-members-next"]');
}

/** Opens a chat from the chat list and waits for its top bar title. */
export async function openDialog(user, title) {
  await user.click('.chatlist-chat', title);
  await user.see('.chat.active .chat-info .peer-title', title);
}

/** Opens the open chat's profile modal. */
export async function openProfile(user) {
  await user.click('.chat.active .chat-info');
  await user.see('[data-testid="peer-profile-modal"]');
}

/** Opens the Edit modal from the open chat's profile. */
export async function openEditModal(user) {
  await openProfile(user);
  await user.click('[data-testid="peer-profile-modal-edit"]');
  await user.see('[data-testid="edit-peer-modal"] [data-ready="true"]');
}

/** Clicks an action from a PeerSelectorRow's overflow menu. */
export async function clickRowMenuAction(server, user, container, name, actionText) {
  const rowWrap = await user.see(`${container} .peer-selector-row-wrap`, name);
  const more = rowWrap.querySelector('.peer-selector-more');
  for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    more.dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
  }
  await until(server, `action menu item "${actionText}"`, () => all(`${container} .ds-action-menu__item`, actionText)[0]);
  await user.click(`${container} .ds-action-menu__item`, actionText);
}

export const SHARED_MEDIA_TAB = '#column-right .shared-media-container.active';

/** Closes the active sidebar tab `tabSelector` via its back/close button. */
export async function closeSidebarTab(user, tabSelector) {
  await user.gone('.sidebar-slider-item.tabs-tab.active.from');
  const target = await user.see(tabSelector);
  const activeTab = all('.sidebar-slider-item.tabs-tab.active').find((tab) => tab === target || tab.contains(target));
  if(!activeTab) {
    throw new Error(`Expected active sidebar tab to match ${tabSelector}`);
  }
  const closeButton = activeTab.querySelector('.sidebar-close-button');
  for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    closeButton.dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
  }
  await user.gone(tabSelector);
}

/** Provides the next `<input type="file">` clicked by the app with `file` and emits `change`. */
export function nextFileInput(file) {
  const nativeClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function(...args) {
    if(this.type === 'file') {
      HTMLInputElement.prototype.click = nativeClick;
      Object.defineProperty(this, 'files', {configurable: true, value: [file]});
      queueMicrotask(() => this.dispatchEvent(new Event('change', {bubbles: true})));
      return;
    }
    return nativeClick.apply(this, args);
  };
}

export async function selectGroupPack(user, server, chat, pack, method) {
  const row = `[data-testid="group-stickers-own-${pack.set.id}"]`;
  await user.see(row, pack.set.title);
  await user.press(row, 'Enter');
  const stickers = await server.request(method);
  expect(stickers.params.channel.channel_id).toBe(chat.id);
  expect(String(stickers.params.stickerset.id)).toBe(pack.set.id);
  await user.see(`${row} .group-stickers-radio.is-checked`);
  await user.see('[data-testid="group-stickers-search-result"]', pack.set.title);
  await user.see('[data-testid="group-stickers-remove"]');
}
