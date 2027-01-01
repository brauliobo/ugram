import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {stickersOf} from '../../telegramApi/world/stickers';

export async function openPacks(seed) {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const store = stickersOf(server.world);
  seed(store);
  const {user} = await boot({server, accounts: [alice]});
  await user.click('[data-navigation-id="settings"]');
  await user.click('[data-testid="settings-row-stickers"]');
  return {server, user, store};
}
