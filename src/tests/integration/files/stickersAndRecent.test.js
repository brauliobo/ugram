import {chatWithBob} from '../chat';
import {openStickerMenu} from '../stickers/panel';
import {stickersOf} from '../../telegramApi/world/stickers';

it('removes a recent sticker from the stickers panel', async() => {
  let stickerDoc;
  const {server, user} = await chatWithBob((world) => {
    const stickers = stickersOf(world);
    const full = stickers.addSet({shortName: 'party_pack', title: 'Party Pack', stickers: [{alt: '🎉', keywords: ['party']}]});
    stickerDoc = full.documents[0];
    stickers.saveRecent(stickerDoc.id);
  });

  await openStickerMenu(user, stickerDoc);
  await user.click('.btn-menu.active .btn-menu-item', 'Remove from Recent');

  const req = await server.request('messages.saveRecentSticker');
  expect(String(req.params.id.id)).toBe(String(stickerDoc.id));
  expect(req.params.pFlags?.unsave ?? req.params.unsave).toBe(true);
  expect(stickersOf(server.world).recentStickers()).toHaveLength(0);
});
