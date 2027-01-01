import {describe, expect, it} from 'vitest';
import '@helpers/peerIdPolyfill';
import {BACKEND_EVENTS} from '@backend/contract/events';
import {PeerStatusKind} from '@backend/model';
import {resolveProviderModel} from '@backend/model/checked';
import {buildModel} from '@backend/runtime';
import {AvatarNew} from '@components/avatarNew';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import getPeerInitials from '@components/wrappers/getPeerInitials';
import {getProfileInitials, getProfilePeerName} from '@components/profile/profilePresentation';
import {createMemoryProvider} from './index';

function createMemoryView(provider) {
  const ctx = Object.freeze({accountNumber: 1, all: false, ack: false});
  return {
    model: buildModel(provider.id, resolveProviderModel(provider), new Set(provider.features)),
    events: provider.events,
    constants: provider.constants,
    session: provider.createService('session', ctx),
    users: provider.createService('users', ctx),
    peers: provider.createService('peers', ctx),
    chats: provider.createService('chats', ctx),
    dialogs: provider.createService('dialogs', ctx),
    messages: provider.createService('messages', ctx),
    profile: provider.createService('profile', ctx),
    settings: provider.createService('settings', ctx),
    files: provider.createService('files', ctx)
  };
}

describe('UI contract tests on memory provider (non-TL frozen entities)', () => {
  it('renders a dialog list row, peer title, avatar, and profile header purely via memory provider', async() => {
    const provider = createMemoryProvider({myId: 1});
    const mem = createMemoryView(provider);

    const alice = provider.store.putUser({
      id: 101,
      firstName: 'Alice',
      lastName: 'Vance',
      handle: 'alice',
      status: 'online',
      bio: 'Non-Telegram user',
      avatar: {id: 'av-101', url: 'data:image/png;base64,AA=='},
      colorIndex: 2,
      flags: {contact: true, verified: true}
    });
    const crew = provider.store.putChat({
      id: 201,
      title: 'Design Crew',
      kind: 'group',
      memberCount: 8,
      about: 'Design channel'
    });
    const msg = provider.receiveMessage({
      peerId: 101,
      senderId: 101,
      body: 'Welcome to MemoryNet',
      flags: {unread: true}
    });

    // 1. Dialog list row rendered from provider.dialogs + provider.peers + provider.messages + provider.model
    const {dialogs} = await mem.dialogs.getDialogs();
    expect(dialogs).toHaveLength(1);
    const dialog = dialogs[0];
    const peer = mem.peers.peekPeer(dialog.peerId);
    const topMsg = mem.messages.peek(dialog.peerId, dialog.topMessageId);

    const row = document.createElement('div');
    row.className = 'chatlist-chat';
    const titleEl = document.createElement('span');
    titleEl.className = 'peer-title';
    titleEl.textContent = mem.model.peer.title(peer);
    const subtitleEl = document.createElement('span');
    subtitleEl.className = 'dialog-subtitle';
    subtitleEl.textContent = topMsg.body;
    const badgeEl = document.createElement('span');
    badgeEl.className = 'dialog-subtitle-badge';
    badgeEl.textContent = String(dialog.unreadCount);
    row.append(titleEl, subtitleEl, badgeEl);

    expect(row.querySelector('.peer-title').textContent).toBe('Alice Vance');
    expect(row.querySelector('.dialog-subtitle').textContent).toBe('Welcome to MemoryNet');
    expect(row.querySelector('.dialog-subtitle-badge').textContent).toBe('1');
    expect(topMsg.id).toBe(msg.id);

    // 2. Peer avatar + profile header rendered via provider.model + provider.profile
    const avatarUrl = await mem.profile.downloadAvatar({peerId: 101});
    const fullPeer = await mem.profile.getFull({peerId: 101});
    const header = document.createElement('header');
    header.className = 'profile-header';
    const img = document.createElement('img');
    img.src = avatarUrl;
    img.alt = getProfileInitials(mem.model.peer.title(alice));
    img.dataset.color = mem.model.peer.avatarColor(alice);
    const nameEl = document.createElement('h2');
    nameEl.textContent = mem.model.peer.title(alice);
    const statusEl = document.createElement('span');
    statusEl.textContent = mem.model.peer.statusKind(alice) === PeerStatusKind.ONLINE ? 'online' : 'offline';
    const bioEl = document.createElement('p');
    bioEl.textContent = fullPeer.bio;
    header.append(img, nameEl, statusEl, bioEl);

    expect(header.querySelector('img').getAttribute('src')).toBe('data:image/png;base64,AA==');
    expect(header.querySelector('img').alt).toBe('AV');
    expect(header.querySelector('img').dataset.color).toBe('violet');
    expect(header.querySelector('h2').textContent).toBe('Alice Vance');
    expect(header.querySelector('span').textContent).toBe('online');
    expect(header.querySelector('p').textContent).toBe('Non-Telegram user');

    // 3. Real UI helpers against frozen non-TL entities:
    const groupTitle = await getPeerTitle({peerId: -crew.id, accountBackend: mem, plainText: true});
    expect(groupTitle).toBe('Design Crew');

    const userTitleFromUi = await getPeerTitle({peerId: alice.id, accountBackend: mem, plainText: true});
    expect(userTitleFromUi).toBe('Alice Vance');

    const onlyFirstNameTitle = await getPeerTitle({peerId: alice.id, accountBackend: mem, plainText: true, onlyFirstName: true});
    expect(onlyFirstNameTitle).toBe('Alice');

    const limitedTitle = await getPeerTitle({peerId: alice.id, accountBackend: mem, plainText: true, limitSymbols: 5});
    expect(limitedTitle).toBe('Alice...');

    const usernameTitle = await getPeerTitle({peerId: alice.id, accountBackend: mem, plainText: true, username: true});
    expect(usernameTitle).toBe('@alice');

    expect(getPeerInitials(alice, mem).textContent).toBe('AV');
    expect(getPeerInitials(crew, mem).textContent).toBe('DC');
    expect(getProfilePeerName(alice, mem)).toBe('Alice Vance');
    expect(getProfilePeerName(crew, mem)).toBe('Design Crew');

    // Only-last-name user, deleted account, and unknown peer
    const lastOnly = provider.store.putUser({id: 102, firstName: '', lastName: 'Solo', handle: 'solo'});
    expect(await getPeerTitle({peerId: lastOnly.id, accountBackend: mem, plainText: true})).toBe('Solo');
    expect(await getPeerTitle({peerId: lastOnly.id, accountBackend: mem, plainText: true, onlyFirstName: true})).toBe('Solo');
    expect(getPeerInitials(lastOnly, mem).textContent).toBe('S');

    const deletedUser = provider.store.putUser({id: 103, firstName: '', lastName: '', flags: {deleted: true}});
    expect(await getPeerTitle({peerId: deletedUser.id, accountBackend: mem, plainText: true})).toBeTruthy();
    expect(getProfilePeerName(deletedUser, mem)).toBe('');

    const unknownTitle = await getPeerTitle({peerId: 9999, accountBackend: mem, plainText: true});
    expect(unknownTitle).toBeTruthy();

    // AvatarNew with explicit peerTitle and non-TL memory peer uses accountBackend.model.peer.avatarColor
    const avatar = AvatarNew({
      peerId: alice.id,
      peer: alice,
      peerTitle: mem.model.peer.title(alice),
      accountBackend: mem,
      size: 40
    });
    expect(avatar.color()).toBe('violet');
    expect(avatar.element.textContent).toBe('AV');
    avatar.dispose();
  });

  it('renders a text message bubble, sends a message, and reacts live to edit and delete events', async() => {
    const provider = createMemoryProvider({myId: 1});
    const mem = createMemoryView(provider);
    provider.store.putUser({id: 101, firstName: 'Alice', lastName: 'Vance', handle: 'alice'});

    const listEl = document.createElement('div');
    listEl.className = 'bubbles';
    const bubbleById = new Map();

    const renderBubble = (message) => {
      const bubble = document.createElement('div');
      bubble.className = mem.model.message.isOutgoing(message) ? 'bubble is-out' : 'bubble is-in';
      bubble.dataset.mid = String(message.id);
      const bodyEl = document.createElement('div');
      bodyEl.className = 'message';
      bodyEl.textContent = message.body;
      bubble.append(bodyEl);
      return bubble;
    };

    const offAppend = mem.events.on(BACKEND_EVENTS.HISTORY_APPEND, ({message}) => {
      const el = renderBubble(message);
      bubbleById.set(message.id, el);
      listEl.append(el);
    });
    const offEdit = mem.events.on(BACKEND_EVENTS.MESSAGE_EDIT, ({mid, message}) => {
      const el = bubbleById.get(mid);
      if(el) el.querySelector('.message').textContent = message.body;
    });
    const offDelete = mem.events.on(BACKEND_EVENTS.HISTORY_DELETE, ({msgs}) => {
      for(const mid of msgs) {
        const el = bubbleById.get(mid);
        if(el) {
          el.remove();
          bubbleById.delete(mid);
        }
      }
    });

    // Send outgoing text message
    const sent = await mem.messages.sendText({peerId: 101, text: 'Hello Alice'});
    expect(listEl.querySelectorAll('.bubble')).toHaveLength(1);
    expect(bubbleById.get(sent.id).classList.contains('is-out')).toBe(true);
    expect(bubbleById.get(sent.id).querySelector('.message').textContent).toBe('Hello Alice');

    // Receive incoming edit
    provider.receiveEdit(101, sent.id, 'Hello Alice (edited)');
    expect(bubbleById.get(sent.id).querySelector('.message').textContent).toBe('Hello Alice (edited)');

    // Receive incoming delete
    provider.receiveDelete(101, [sent.id]);
    expect(listEl.querySelectorAll('.bubble')).toHaveLength(0);
    expect(bubbleById.has(sent.id)).toBe(false);

    offAppend();
    offEdit();
    offDelete();
  });
});
