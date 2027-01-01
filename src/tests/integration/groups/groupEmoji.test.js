import {aliceWithContacts, openDialog, selectGroupPack} from './setup';

it('sets the group emoji pack from the composer', async() => {
  const {server, user, hall, pack} = await aliceWithContacts((world, {alice, bob}) => {
    const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]});
    hall.level = 10;
    const pack = world.stickers.addSet({title: 'Seasons', shortName: 'town_seasons', emojis: true});
    return {hall, pack};
  });
  await openDialog(user, 'Town hall');
  await user.click('[data-testid="chat-composer-emoji"]');
  await user.click('#content-emoji [aria-label="Group Emoji Pack"]');
  await user.see('[data-testid="group-stickers-tab"][data-mode="emoji"]');
  await selectGroupPack(user, server, hall, pack, 'channels.setEmojiStickers');
});
