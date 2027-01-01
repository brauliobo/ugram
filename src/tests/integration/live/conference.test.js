import './browser';
import {boot} from '../app';
import {openChat} from '../chat';
import {texts} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {ConferencePeer} from './conferencePeer';

const GROUP_CALL = '[data-testid="group-call-popup"]';

test('Alice joins a conference, exchanges verified encrypted chat, recovers a missed block and sees removal', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = server.world.addUser({firstName: 'Carol', phone: '15550100003'});
  server.world.addContact(alice, carol);
  server.world.send(carol.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hi Alice'});

  const bobPeer = new ConferencePeer(server, bob);
  const call = await bobPeer.start();
  server.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Joining conference?'});
  bobPeer.invite(alice);

  const bobPeer2 = new ConferencePeer(server, bob);
  const call2 = await bobPeer2.start();
  const validUrl = `https://t.me/call/${call2.inviteHash}`;
  const expiredUrl = 'https://t.me/call/expired-slug';
  server.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {
    text: `Old ${expiredUrl}`,
    entities: [{_: 'messageEntityUrl', offset: 4, length: expiredUrl.length}]
  });
  server.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {
    text: `Join ${validUrl}`,
    entities: [{_: 'messageEntityUrl', offset: 5, length: validUrl.length}]
  });

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Bob');

  // Expired conference link shows error toast; valid slug link joins via inputGroupCallSlug and leaves cleanly.
  await user.click('.chat.active a.anchor-url', expiredUrl);
  await user.see('.toast.is-visible', "Unfortunately, you can't access this message");
  await user.click('.chat.active');
  await user.gone('.toast.is-visible');

  await user.click('.chat.active a.anchor-url', validUrl);
  const slugJoinReq = await server.request('phone.joinGroupCall');
  expect(slugJoinReq.params.call).toEqual({_: 'inputGroupCallSlug', slug: call2.inviteHash});

  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} h2`, 'Encrypted call');
  await user.see(`${GROUP_CALL} p[role="status"]`, '2 participants');

  await user.click(`${GROUP_CALL} button[aria-label="Leave"]`);
  await server.request('phone.leaveGroupCall', (p) => String(p.call.id) === String(call2.id));
  await user.gone(GROUP_CALL);

  // Enable fake interval timers after real-timer chat renders (jsdom drives rAF with setInterval);
  // Date follows the same clock, so key epochs age with the scenario's time.
  vi.useFakeTimers({toFake: ['setInterval', 'clearInterval', 'Date']});
  await user.click('.chat.active .anchor-join-conference');
  const joinReq = await server.request('phone.joinGroupCall', (_p, req) => req !== slugJoinReq);
  expect(joinReq.params.public_key).toBeInstanceOf(Uint8Array);
  expect(joinReq.params.block).toBeInstanceOf(Uint8Array);

  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} h2`, 'Encrypted call');
  await user.see(`${GROUP_CALL} p[role="status"]`, '2 participants');

  // Bob applies Alice's self-add block and completes the commit/reveal verification round.
  await bobPeer.sync();
  await vi.advanceTimersByTimeAsync(1500);
  await bobPeer.sync();
  await vi.advanceTimersByTimeAsync(1500);
  await bobPeer.sync();
  await user.see(`${GROUP_CALL} .group-call-native__fingerprint span`);
  expect(texts(`${GROUP_CALL} .group-call-native__fingerprint span`)).toEqual(bobPeer.emojis());

  // Encrypted messages in both directions; server sees only ciphertext bytes.
  await user.see('.group-call-chat__header', 'End-to-end encrypted');
  await user.type('.group-call-chat__composer input[type="text"]', 'Hello Bob privately');
  await user.click('.group-call-chat__composer button[type="submit"]');
  const encReq = await server.request('phone.sendGroupCallEncryptedMessage');
  expect(Buffer.from(encReq.params.encrypted_message).toString('utf8')).not.toContain('Hello Bob privately');
  await expect(bobPeer.decryptMessage(alice, encReq.params.encrypted_message)).resolves.toBe('Hello Bob privately');
  await user.see('.group-call-chat__message', 'Hello Bob privately');

  await bobPeer.sendEncryptedMessage(alice, 'Secret from Bob');
  await user.see('.group-call-chat__message', 'Secret from Bob');

  // Invite Carol from inside Call Settings; Carol joins while her chain block push is missed.
  await user.click(`${GROUP_CALL} button[aria-label="Settings"]`);
  await user.click('[data-testid="call-settings-invite-members"]');
  await user.click('.popup-forward .chatlist-chat', 'Carol');
  await user.click('.popup-forward .popup-footer-button', 'Send');
  await server.request('phone.inviteConferenceCallParticipant');
  await user.see('.call-settings-invite-summary', '1 members invited');
  await user.click('.call-settings-popup .btn-icon.popup-close');

  const carolPeer = new ConferencePeer(server, carol);
  await carolPeer.join(call, {relayBlock: false});

  // Missed block recovery: Alice polls chain blocks and participants without having received the push.
  const chainBefore = server.requestsOf('phone.getGroupCallChainBlocks').length;
  await vi.advanceTimersByTimeAsync(1500);
  await vi.advanceTimersByTimeAsync(5000);
  await user.see(`${GROUP_CALL} p[role="status"]`, '3 participants');
  await user.see(`${GROUP_CALL} .group-call-participant`, 'Carol');
  expect(server.requestsOf('phone.getGroupCallChainBlocks').length).toBeGreaterThan(chainBefore);

  // Sync keys across all 3 participants and verify Carol decrypts Alice's next encrypted message.
  await bobPeer.sync();
  await carolPeer.sync();
  await vi.advanceTimersByTimeAsync(1500);
  await bobPeer.sync();
  await carolPeer.sync();

  await user.type('.group-call-chat__composer input[type="text"]', '**All three** verified');
  await user.click('.group-call-chat__composer button[type="submit"]');
  const encReq2 = await server.request('phone.sendGroupCallEncryptedMessage', (_p, req) => req !== encReq);
  await user.see('.group-call-chat__message strong', 'All three');
  await expect(carolPeer.decryptMessage(alice, encReq2.params.encrypted_message)).resolves.toBe('All three verified');

  // Bob removes Carol via a real change-state block; Alice applies it and drops Carol from the roster.
  await bobPeer.removeParticipant(carol);
  await vi.advanceTimersByTimeAsync(5000);
  await user.gone(`${GROUP_CALL} .group-call-participant`, 'Carol');
  await user.see(`${GROUP_CALL} p[role="status"]`, '2 participants');

  // The previous key stays usable for 10 s after a change (as in tdlib); after that Carol reads nothing new.
  await vi.advanceTimersByTimeAsync(10_000);
  await user.type('.group-call-chat__composer input[type="text"]', 'Only Bob now');
  await user.click('.group-call-chat__composer button[type="submit"]');
  const afterRemoval = await server.request('phone.sendGroupCallEncryptedMessage', (_p, req) =>
    req !== encReq && req !== encReq2);
  const packet = afterRemoval.params.encrypted_message;
  await expect(bobPeer.decryptMessage(alice, packet)).resolves.toBe('Only Bob now');
  await expect(carolPeer.decryptMessage(alice, packet)).rejects.toThrow('no matching active epoch');

  // Conference sync watchdog: when participant polling stalls >= 15s, it forces a getGroupCall recovery fetch.
  const holdParticipants = server.hold('phone.getGroupParticipants');
  expect(server.requestsOf('phone.getGroupCall')).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(20_000);
  await server.request('phone.getGroupCall', (params) => params.call.id === call.id);
  holdParticipants.release();
  await user.click(`${GROUP_CALL} button[aria-label="Leave"]`);
  await server.request('phone.leaveGroupCall', (params) => params.call.id === call.id);
  await user.gone(GROUP_CALL);
  const count = server.requestsOf('phone.getGroupCallChainBlocks').length;
  const reloads = server.requestsOf('phone.getGroupCall').length;
  await vi.advanceTimersByTimeAsync(20_000);
  expect(server.requestsOf('phone.getGroupCallChainBlocks')).toHaveLength(count);
  expect(server.requestsOf('phone.getGroupCall')).toHaveLength(reloads);

  vi.useRealTimers();
  bobPeer.destroy();
  bobPeer2.destroy();
  carolPeer.destroy();
}, 60_000);
