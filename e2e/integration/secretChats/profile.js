export function seedContact(telegram) {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  return alice;
}

export async function openSecretChat(page) {
  const popup = page.locator('.secret-chat');
  async function openFromProfile() {
    await page.locator('[data-profile-action="more"]').click();
    await page.locator('.profile-more-menu button', {hasText: 'Secret Chat'}).click();
  }
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await page.locator('.chat.active .chat-info .peer-title', {hasText: 'Bob'}).click();
  await openFromProfile();
  return {popup, openFromProfile};
}
