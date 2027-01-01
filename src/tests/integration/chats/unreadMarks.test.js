import {chatWithBob, peerUser} from '../chat';
import {seeChatHasUnread} from '../chatlist/helpers';
import {setUnreadMark} from '../../telegramApi/world/chatlist';

it('loads manual unread marks after synchronizing the dialog list', async() => {
  const {server, user} = await chatWithBob((world, alice, bob) => {
    world.send(alice.id, peerUser(bob), {text: 'See you soon'});
    setUnreadMark(world, alice.id, peerUser(bob), true, {notify: false});
  });
  await user.see('.chatlist-chat', 'Bob');
  await server.request('messages.getDialogUnreadMarks');
  await seeChatHasUnread(server, 'Bob');
  expect(server.requestsOf('messages.getDialogUnreadMarks')).toHaveLength(1);
});
