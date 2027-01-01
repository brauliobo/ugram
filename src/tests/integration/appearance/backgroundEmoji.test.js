import {chatWithBob} from '../chat';

it('sets a background emoji alongside the name color', async() => {
  const {server, user} = await chatWithBob((world, alice) => {
    alice.premium = true;
    world.backgroundEmojis = [world.files.customEmoji(504).id];
  });
  await user.see('.chatlist-chat', 'Bob');
  await user.click('[data-navigation-id="settings"]');
  await user.click('[data-testid="settings-row-general"]');
  await user.click('[data-testid="general-your-name-color"]');
  await user.click('button', 'Background emoji');
  await user.click('.emoji-category .custom-emoji[data-doc-id="504"]');
  expect((await server.request('account.updateColor')).params.color.background_emoji_id).toBe(504);
  await user.see('.general-settings button', 'Remove');
});
