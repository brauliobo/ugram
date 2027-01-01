import {aliceWithContacts, closeSidebarTab, openDialog, openEditModal, selectGroupPack, SHARED_MEDIA_TAB} from './setup';
import {enableReactions, setChatReactions} from '../../telegramApi/world/reactions';

it('enables all reactions and selects a group sticker pack', async() => {
  const {server, user, hall, pack} = await aliceWithContacts((world, {alice, bob}) => {
    enableReactions(world, {reactions: [{emoticon: '👍', title: 'Like'}]});
    const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]});
    setChatReactions(hall, {availableReactions: {_: 'chatReactionsNone'}});
    const pack = world.stickers.addSet({title: 'Animals', shortName: 'town_animals'});
    return {hall, pack};
  });

  await openDialog(user, 'Town hall');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-reactions"]');
  await user.click('[data-testid="chat-reactions-mode-all"] input');
  await user.see('[data-testid="chat-reactions-allow-custom"][aria-checked="true"]');
  await user.click('[data-testid="chat-reactions-save"]:not(.hide)');
  const save = await server.request('messages.setChatAvailableReactions');
  expect(save.params).toMatchObject({
    peer: {channel_id: hall.id},
    available_reactions: {_: 'chatReactionsAll', pFlags: {allow_custom: true}}
  });
  await user.see('[data-testid="chat-reactions-save"].hide');
  await closeSidebarTab(user, '[data-testid="chat-reactions-tab"]');
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');
  await openEditModal(user);
  await user.see('[data-testid="edit-peer-reactions-value"]', 'All');
  await user.click('[data-testid="edit-peer-stickers"]');
  await selectGroupPack(user, server, hall, pack, 'channels.setStickers');
});
