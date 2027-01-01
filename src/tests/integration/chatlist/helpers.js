import {until} from '../user';

const textOf = (el) => el?.textContent.replace(/\s+/g, ' ').trim() ?? '';

export function scrollList(list, top) {
  list.scrollTop = top;
  list.dispatchEvent(new Event('scroll'));
}

export function expectUniqueTitles(container) {
  const titles = chatTitles(container);
  expect(new Set(titles).size).toBe(titles.length);
}

export const chatRows = (container) => {
  const target = typeof container === 'function' ?
    container() :
    (typeof container === 'string' ? document.querySelector(container) : container);
  if(container && !target) {
    return [];
  }
  const root = target || document.querySelector('#folders-container .folders-scrollable.active') || document.querySelector('#folders-container') || document;
  return [...root.querySelectorAll('.chatlist-chat:not(archive-dialog)')]
  .sort((a, b) => (Number.parseFloat(a.style?.top) || 0) - (Number.parseFloat(b.style?.top) || 0));
};

const rowTitle = (row) => textOf(row.querySelector('.user-title .peer-title-inner') || row.querySelector('.user-title'));

export const chatRow = (name, container) => chatRows(container)
.find((row) => rowTitle(row) === name);

export const chatTitles = (container) => chatRows(container).map(rowTitle);
export const chatSubtitle = (name, container) => textOf(chatRow(name, container)?.querySelector('.dialog-subtitle'));
export const chatUnread = (name, container) => textOf(chatRow(name, container)?.querySelector('.dialog-subtitle-badge-unread.is-visible'));
export const chatStatus = (name, container) => {
  const row = chatRow(name, container);
  if(row?.querySelector('.sending-status-icon-checks')) return 'read';
  if(row?.querySelector('.sending-status-icon-check')) return 'sent';
  if(row?.querySelector('.sending-status-icon-sending')) return 'sending';
  return '';
};
export const seeChatOrder = (server, titles, container) => until(
  server,
  `order ${titles.join(', ')}`,
  () => JSON.stringify(chatTitles(container)) === JSON.stringify(titles)
);
export const seeChatStatus = (server, name, status, container) => until(server, `status ${status} on ${name}`, () => chatStatus(name, container) === status);
export const seeChatUnread = (server, name, count, container) => until(server, `unread ${count} on ${name}`, () => chatUnread(name, container) === count);
export const isChatUnread = (name, container) => !!chatRow(name, container)?.querySelector('.dialog-subtitle-badge-unread.is-visible');
export const seeChatHasUnread = (server, name, unread = true, container) => until(server, `unread=${unread} on ${name}`, () => isChatUnread(name, container) === unread);
export const isChatPinned = (name, container) => !!chatRow(name, container)?.querySelector('.dialog-subtitle-badge-pinned.is-visible');
export const isChatMuted = (name, container) => {
  const row = chatRow(name, container);
  return !!row && row.classList.contains('is-muted') && !row.classList.contains('backwards');
};
export const seeChatPinned = (server, name, pinned = true, container) => until(server, `pinned=${pinned} on ${name}`, () => isChatPinned(name, container) === pinned);
export const seeChatMuted = (server, name, muted = true, container) => until(server, `muted=${muted} on ${name}`, () => isChatMuted(name, container) === muted);

export async function chooseChatMenu(server, user, name, item, container) {
  const row = await until(server, `row ${name}`, () => chatRow(name, container));
  row.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, button: 2}));
  await user.click('.btn-menu.active .btn-menu-item', item);
}

export async function openChatByTitle(user, name) {
  await user.see('.chatlist-chat .user-title', name);
  await user.click('.chatlist-chat .user-title', name);
  await user.see('.chat.active .bubble .translatable-message');
}

/** Gives `.scrollable` containers a desktop height in jsdom so virtual lists render a full screen of rows. */
export function giveViewportHeight(height = 720) {
  const apply = (el) => {
    if(!el || Object.getOwnPropertyDescriptor(el, 'clientHeight')) {
      return;
    }
    Object.defineProperty(el, 'clientHeight', {value: height, configurable: true});
    el.dispatchEvent(new Event('scroll'));
  };
  document.querySelectorAll('.scrollable').forEach(apply);
  const observer = new MutationObserver((records) => {
    for(const record of records) {
      for(const node of record.addedNodes) {
        if(node.nodeType !== 1) {
          continue;
        }
        if(node.classList?.contains('scrollable')) {
          apply(node);
        }
        node.querySelectorAll?.('.scrollable').forEach(apply);
      }
    }
  });
  observer.observe(document.body, {childList: true, subtree: true});
  onTestFinished(() => observer.disconnect());
  return () => observer.disconnect();
}
