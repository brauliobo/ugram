import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {stickersOf} from '../../telegramApi/world/stickers';

it('browses installed sticker sets in settings and previews one', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const full = stickersOf(server.world).addSet({shortName: 'party_pack', title: 'Party Pack'});
  const {user} = await boot({server, accounts: [alice]});

  await user.click('[data-navigation-id="settings"]');
  await user.click('[data-testid="settings-row-stickers"]');
  await user.click(`[data-testid="stickers-installed-set-${full.set.id}"]`);
  await user.see('[data-testid="sticker-set-preview"]', 'Party Pack');
});
