import {openChat} from '../chat';

export async function openSecretChat(user) {
  await openChat(user, 'Bob');
  await user.click('.chat.active .chat-info .peer-title', 'Bob');
  await user.click('[data-profile-action="more"]');
  await user.click('.profile-more-menu button', 'Secret Chat');
}
