import {chatWithBob, openChat} from '../chat';
import {addStickerSet, recentStickersFor} from '../../telegramApi/world/extras';

it('removes a recent sticker from the stickers panel', async() => {
  let stickerDoc;
  const {server, user, alice} = await chatWithBob((world, alice) => {
    const full = addStickerSet(world, {id: 9001, shortName: 'party_pack', title: 'Party Pack'});
    stickerDoc = full.documents[0];
    recentStickersFor(world, alice.id).push(stickerDoc);
  });

  await openChat(user, 'Bob');
  await user.click('[data-testid="chat-composer-emoji"]');
  await user.see('[data-testid="emoticons-dropdown"].active');
  await user.click('[data-testid="emoticons-tab-stickers"]');
  const item = await user.see(`.super-stickers [data-doc-id="${stickerDoc.id}"]`);

  item.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, button: 2}));
  await user.click('.btn-menu.active .btn-menu-item', 'Remove from Recent');

  const req = await server.request('messages.saveRecentSticker');
  expect(String(req.params.id.id)).toBe(String(stickerDoc.id));
  expect(req.params.unsave).toBe(true);
  expect(recentStickersFor(server.world, alice.id)).toHaveLength(0);
});
