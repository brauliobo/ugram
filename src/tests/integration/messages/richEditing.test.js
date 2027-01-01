import {chatWithBob, openChat, peerUser} from '../chat';
import {extrasFor} from '../../telegramApi/world/extras';

it('proofreads a rich post and applies its corrected title as a title', async() => {
  const source = 'helo world';
  const result = 'Hello world';
  const {server, user} = await chatWithBob((world, alice, bob) => {
    world.send(alice.id, peerUser(bob), {
      text: source,
      richMessage: {
        _: 'richMessage', pFlags: {}, photos: [], documents: [],
        blocks: [{_: 'pageBlockTitle', text: {_: 'textPlain', text: source}}]
      }
    });
    extrasFor(world).compositions.push({source, proofread: true, result});
  });
  await openChat(user, 'Bob');
  await user.contextMenu('.bubble.is-out .message', source);
  await user.click('.chat-contextmenu.active .btn-menu-item', 'AI Editor');
  await user.click('[data-testid="ai-editor-tab-fix"]');
  await user.see('.ai-editor-result', result);
  expect((await server.request('messages.composeRichMessageWithAI')).params.pFlags.proofread).toBe(true);
  await user.click('[data-testid="ai-editor-apply"]');
  await user.see('.bubble.is-out .message', result);
  const {params} = await server.request('messages.editMessage');
  expect(params.rich_message.blocks[0]).toMatchObject({_: 'pageBlockTitle', text: {text: result}});
});
