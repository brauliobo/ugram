import {boot} from '../app';
import {chooseInMessageMenu, openChat, send} from '../chat';
import {all} from '../user';
import {TelegramServer} from '../../telegramApi/server';

function selectTextIn(element, substring) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while(walker.nextNode()) {
    const node = walker.currentNode;
    const idx = node.textContent.indexOf(substring);
    if(idx !== -1) {
      const range = document.createRange();
      range.setStart(node, idx);
      range.setEnd(node, idx + substring.length);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
  }
  throw new Error(`Text "${substring}" not found in element`);
}

it('replies with a quote, edits in place, deletes for everyone, and applies the other side edits and deletions', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = server.world.addUser({firstName: 'Carol', phone: '15550100003'});
  const team = server.world.addGroup({title: 'Team', creator: alice, members: [bob, carol]});

  const bobOriginal = server.world.send(bob.id, team.peer, {
    text: 'Original bold target',
    entities: [{_: 'messageEntityBold', offset: 9, length: 4}]
  }).message;

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Team');

  // Incoming group message shows sender name.
  const bobBubble = await user.see('.bubble.is-in', 'Original bold target');
  expect(bobBubble.textContent).toContain('Bob');

  // Select a slice and reply with a quote.
  const bobTextEl = bobBubble.querySelector('.translatable-message');
  selectTextIn(bobTextEl, 'bold');
  await chooseInMessageMenu(user, 'Original bold target', 'Quote');
  await user.see('.reply-wrapper', 'Bob');
  await user.see('.reply-wrapper', 'bold');

  await send(user, 'Alice quoted reply');
  const aliceBubble = await user.see('.bubble.is-out.is-sent', 'Alice quoted reply');
  expect(aliceBubble.querySelector('.reply')?.textContent).toContain('Bob');
  expect(aliceBubble.querySelector('.reply')?.textContent).toContain('bold');

  const sendReq = await server.request('messages.sendMessage');
  expect(sendReq.params.reply_to).toMatchObject({
    reply_to_msg_id: bobOriginal.id,
    quote_text: 'bold'
  });

  // Edit and keep quote header + edited mark; a follow-up edit patches the same DOM node in place.
  await chooseInMessageMenu(user, 'Alice quoted reply', 'Edit');
  await send(user, 'Alice edited reply');
  const editedBubble = await user.see('.bubble.is-out', 'Alice edited reply');
  expect(editedBubble === aliceBubble).toBe(true);
  await user.see('.bubble.is-out .time', 'edited');
  expect(editedBubble.querySelector('.reply')?.textContent).toContain('bold');
  expect((await server.request('messages.editMessage')).params.message).toBe('Alice edited reply');

  await chooseInMessageMenu(user, 'Alice edited reply', 'Edit');
  await send(user, 'Alice edited twice');
  const editedTwiceBubble = await user.see('.bubble.is-out', 'Alice edited twice');
  expect(editedTwiceBubble).toBe(editedBubble);

  // Unchanged edit triggers MESSAGE_NOT_MODIFIED cleanly and keeps the message intact.
  const editsBefore = server.requestsOf('messages.editMessage').length;
  await chooseInMessageMenu(user, 'Alice edited twice', 'Edit');
  await send(user, 'Alice edited twice');
  const notModifiedReq = await server.request('messages.editMessage', () => server.requestsOf('messages.editMessage').length > editsBefore);
  expect(notModifiedReq.error?.type).toBe('MESSAGE_NOT_MODIFIED');
  await user.see('.bubble.is-out .translatable-message', 'Alice edited twice');

  // Other side replies, edits in place, and deletes for everyone.
  const aliceSent = server.world.history(alice.id, team.peer).find((m) => m.message === 'Alice edited twice');
  const bobReply = server.device(bob).send(team, 'Bob side reply', {replyTo: aliceSent.id});
  const bobReplyBubble = await user.see('.bubble.is-in', 'Bob side reply');
  expect(bobReplyBubble.textContent).toContain('Bob');
  expect(bobReplyBubble.querySelector('.reply')?.textContent).toContain('Alice');

  server.device(bob).edit(team, bobReply.id, 'Bob side edited');
  const bobEditedBubble = await user.see('.bubble.is-in', 'Bob side edited');
  await user.see('.bubble.is-in .time', 'edited');
  expect(bobEditedBubble).toBe(bobReplyBubble);

  server.device(bob).delete([bobReply.id], true);
  await user.see('.bubble.is-in.is-ugram-deleted', 'Deleted message');
  expect(server.world.history(alice.id, team.peer).some((m) => m.id === bobReply.id)).toBe(false);

  // Alice deletes her edited reply for everyone.
  await chooseInMessageMenu(user, 'Alice edited twice', 'Delete');
  const revokeBox = await user.see('.popup-delete-chat input[type="checkbox"]');
  if(!revokeBox.checked) {
    revokeBox.click();
  }
  await user.click('.popup-delete-chat button', 'Delete');
  await user.see('.bubble.is-out.is-ugram-deleted', 'Deleted message');
  expect(server.world.history(alice.id, team.peer).some((m) => m.id === aliceSent.id)).toBe(false);
  const delReq = await server.request('messages.deleteMessages');
  expect(delReq.params.id).toContain(aliceSent.id);
  expect(delReq.params.pFlags?.revoke).toBe(true);
});
