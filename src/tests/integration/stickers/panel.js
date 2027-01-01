import {openChat} from '../chat';

export async function openStickerMenu(user, document) {
  await openChat(user, 'Bob');
  await user.click('[data-testid="chat-composer-emoji"]');
  await user.see('[data-testid="emoticons-dropdown"].active');
  await user.click('[data-testid="emoticons-tab-stickers"]');
  await user.contextMenu('.super-stickers [data-doc-id="' + document.id + '"]');
}
