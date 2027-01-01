import {giftsWorld} from '../../telegramApi/world/gifts';
import {peerUser} from '../../telegramApi/world/entities';
import {chatWithBob} from '../chat';
import {settingsState} from '../../telegramApi/world/settings';

it('clears recent emoji statuses and selects a collectible in the status picker', async() => {
  let modelId;
  const {server, user} = await chatWithBob((world, alice) => {
    alice.premium = true;
    const recent = world.files.customEmoji(501);
    const {gift} = giftsWorld(world).addUniqueGift(peerUser(alice.id), {id: '503'});
    modelId = gift.attributes[0].document.id;
    settingsState(world, alice.id).recentStatuses = [{_: 'emojiStatus', pFlags: {}, document_id: recent.id}];
  });
  await user.click('.sidebar-emoji-status');
  await user.click('.emoji-category button', 'Clear recent statuses');
  await user.click('.popup-confirmation .popup-button', 'Clear recent statuses');
  await server.request('account.clearRecentEmojiStatuses');
  await user.gone('.popup-confirmation');
  await user.gone('.emoji-category button', 'Clear recent statuses');
  await user.click('.sidebar-emoji-status');
  await user.click(`.emoji-category .custom-emoji[data-doc-id="${modelId}"]`);
  expect((await server.request('account.updateEmojiStatus')).params.emoji_status.collectible_id).toBe(503);
  await user.see('.sidebar-emoji-status-emoji');
});
