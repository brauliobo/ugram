import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {addStickerSet} from '../../telegramApi/world/extras';

it('browses installed sticker sets in settings and previews one', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  addStickerSet(server.world, {id: 9001, shortName: 'party_pack', title: 'Party Pack'});
  const {user} = await boot({server, accounts: [alice]});

  await user.click('[data-navigation-id="settings"]');
  await user.click('[data-testid="settings-row-stickers"]');
  await user.click('[data-testid="stickers-installed-set-9001"]');
  await user.see('[data-testid="sticker-set-preview"]', 'Party Pack');
});
