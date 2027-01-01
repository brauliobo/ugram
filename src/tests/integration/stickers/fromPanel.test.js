import {chatWithBob} from '../chat';
import {openStickerMenu} from './panel';

it('adds a sticker from the chat panel to a personal pack', async() => {
  let source, destination;
  const {server, user} = await chatWithBob((world) => {
    const store = world.stickers;
    source = store.addSet({title: 'Garden', shortName: 'garden'}).documents[0];
    destination = store.addSet({title: 'Favorites', shortName: 'favorites', creator: true}).set;
    store.saveRecent(source.id);
  });
  await openStickerMenu(user, source);
  await user.click('.btn-menu.active .btn-menu-item', 'Add a sticker');
  await user.click('[data-testid^="stickers-destination-set-"]', 'Favorites');
  await user.click('[data-testid="save-sticker"]:not(:disabled)');
  const {params} = await server.request('stickers.addStickerToSet');
  expect(String(params.stickerset.id)).toBe(String(destination.id));
  expect(String(params.sticker.document.id)).toBe(String(source.id));
  await user.see('[data-testid^="edit-sticker-"]:nth-child(3)');
});
