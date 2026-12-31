import {describe, expect, it} from 'vitest';
import {validateProvider} from '@backend';
import {BACKEND_EVENTS} from '@backend/contract/events';
import {BACKEND_PROVIDER_CONSTANT_KEYS} from '@backend/constants';
import {
  DialogKind,
  EntityKind,
  MediaKind,
  MessageActionKind,
  MessageKind,
  PeerFullKind,
  PeerKind,
  PeerRefKind,
  PeerStatusKind,
  TypingActionKind
} from '@backend/model';
import {resolveProviderModel} from '@backend/model/checked';
import {createTelegramProvider} from '@/backends/telegram';
import {
  createMemoryProvider,
  makeMemoryChat,
  makeMemoryDialog,
  makeMemoryFormatRun,
  makeMemoryFullPeer,
  makeMemoryMediaEnvelope,
  makeMemoryMessage,
  makeMemoryPeerRef,
  makeMemoryPhoto,
  makeMemoryServiceMessage,
  makeMemoryUser
} from './index';

function providerSupports(provider, feature) {
  if(typeof provider.supports === 'function') return provider.supports(feature);
  if(Array.isArray(provider.features)) return provider.features.includes(feature);
  if(provider.features instanceof Set) return provider.features.has(feature);
  return Boolean(provider.capabilities?.[feature]);
}

function runProviderModelConformance(providerName, createProvider, fixtures) {
  describe(`provider conformance (${providerName})`, () => {
    it('exposes provider metadata, constants, events bus, and core feature declaration', () => {
      const provider = createProvider();
      expect(typeof provider.id).toBe('string');
      expect(provider.id.length).toBeGreaterThan(0);
      expect(providerSupports(provider, 'core')).toBe(true);
      for(const key of BACKEND_PROVIDER_CONSTANT_KEYS) {
        expect(Object.prototype.hasOwnProperty.call(provider.constants, key)).toBe(true);
      }
      expect(typeof provider.events.on).toBe('function');
      expect(typeof provider.events.addEventListener).toBe('function');
      expect(typeof provider.events.removeEventListener).toBe('function');
    });

    it('implements core neutral peer model readers consistently', () => {
      const {model} = createProvider();
      expect(model.peer.kind(fixtures.user)).toBe(PeerKind.USER);
      expect(model.peer.isUser(fixtures.user)).toBe(true);
      expect(model.peer.isContact(fixtures.user)).toBe(true);
      expect(model.peer.isVerified(fixtures.user)).toBe(true);
      expect(model.peer.isBot(fixtures.user)).toBe(false);
      expect(model.peer.id(fixtures.user)).toBe(fixtures.userId);
      expect(model.peer.activeUsernames(fixtures.user)).toEqual(['alice']);
      expect(model.peer.statusKind(fixtures.userStatus)).toBe(PeerStatusKind.ONLINE);
      expect(model.peer.hasPhoto(fixtures.user)).toBe(true);
      expect(typeof model.peer.avatarColor(fixtures.user)).toBe('string');
      expect(Array.isArray(model.peer.colors(fixtures.user))).toBe(true);

      expect(model.peer.kind(fixtures.group)).toBe(PeerKind.GROUP);
      expect(model.peer.isAnyGroup(fixtures.group)).toBe(true);
      expect(model.peer.isBroadcast(fixtures.group)).toBe(false);

      expect(model.peer.kind(fixtures.channel)).toBe(PeerKind.CHANNEL);
      expect(model.peer.isChannel(fixtures.channel)).toBe(true);
      expect(model.peer.isBroadcast(fixtures.channel)).toBe(true);

      expect(model.peer.kind(null)).toBe(PeerKind.EMPTY);
      expect(model.peer.isEmpty(null)).toBe(true);
      expect(model.peer.refKind(fixtures.userRef)).toBe(PeerRefKind.USER);
      expect(model.peer.peerId(fixtures.userRef)).toBe(fixtures.userId);
      expect(model.peer.fullKind(fixtures.userFull)).toBe(PeerFullKind.USER);
    });

    it('implements core neutral message, media, dialog, and entity model readers consistently', () => {
      const {model} = createProvider();
      expect(model.message.kind(fixtures.textMessage)).toBe(MessageKind.REGULAR);
      expect(model.message.isRegular(fixtures.textMessage)).toBe(true);
      expect(model.message.isOutgoing(fixtures.textMessage)).toBe(true);
      expect(model.message.isUnread(fixtures.textMessage)).toBe(false);
      expect(model.message.media(fixtures.textMessage)).toBeUndefined();

      expect(model.message.kind(fixtures.photoMessage)).toBe(MessageKind.REGULAR);
      const innerMedia = model.message.media(fixtures.photoMessage);
      expect(innerMedia).toBeDefined();
      expect(model.media.kind(fixtures.photoMedia)).toBe(MediaKind.PHOTO);
      expect(model.media.isSpoiler(fixtures.photoMedia)).toBe(true);
      expect(model.media.isPhoto(innerMedia)).toBe(true);
      expect(model.media.dimensions(innerMedia)).toEqual({w: 640, h: 480});

      const checkedModel = resolveProviderModel(createProvider());
      expect(() => checkedModel.media.kind(innerMedia)).toThrow(TypeError);
      expect(() => checkedModel.media.isSpoiler(innerMedia)).toThrow(TypeError);
      expect(() => checkedModel.media.isPhoto(fixtures.photoMedia)).toThrow(TypeError);
      expect(() => checkedModel.media.dimensions(fixtures.photoMedia)).toThrow(TypeError);

      expect(model.message.kind(fixtures.serviceMessage)).toBe(MessageKind.SERVICE);
      expect(model.message.isService(fixtures.serviceMessage)).toBe(true);
      expect(model.message.actionKind(fixtures.serviceAction)).toBe(MessageActionKind.CHAT_CREATE);
      expect(model.message.typingActionKind(fixtures.typingAction)).toBe(TypingActionKind.TYPING);

      expect(model.dialog.kind(fixtures.dialog)).toBe(DialogKind.DIALOG);
      expect(model.dialog.isDialog(fixtures.dialog)).toBe(true);
      expect(model.dialog.isPinned(fixtures.dialog)).toBe(true);
      expect(model.dialog.isUnreadMark(fixtures.dialog)).toBe(false);

      expect(model.entity.kind(fixtures.boldEntity)).toBe(EntityKind.BOLD);
      const created = model.entity.create(EntityKind.ITALIC, {offset: 0, length: 4});
      expect(model.entity.kind(created)).toBe(EntityKind.ITALIC);
    });
  });
}

runProviderModelConformance('memory', () => createMemoryProvider(), {
  userId: 101,
  user: makeMemoryUser({
    id: 101,
    firstName: 'Alice',
    lastName: 'Vance',
    handle: 'alice',
    status: 'online',
    avatar: {id: 'av-101', url: 'data:image/png;base64,AA=='},
    flags: {contact: true, verified: true}
  }),
  userStatus: 'online',
  userRef: makeMemoryPeerRef(101),
  userFull: makeMemoryFullPeer({id: 101, isUser: true, bio: 'Bio'}),
  group: makeMemoryChat({id: 201, title: 'Design Crew', kind: 'group'}),
  channel: makeMemoryChat({id: 301, title: 'News', kind: 'channel'}),
  textMessage: makeMemoryMessage({id: 1, peerId: 101, senderId: 1, body: 'Hi', flags: {outgoing: true}}),
  photoMedia: makeMemoryMediaEnvelope({
    mediaKind: 'photo',
    asset: makeMemoryPhoto({id: 'ph-1', width: 640, height: 480}),
    spoiler: true
  }),
  photoMessage: makeMemoryMessage({
    id: 2,
    peerId: 101,
    senderId: 1,
    attachment: makeMemoryMediaEnvelope({
      mediaKind: 'photo',
      asset: makeMemoryPhoto({id: 'ph-1', width: 640, height: 480}),
      spoiler: true
    }),
    flags: {outgoing: true}
  }),
  serviceMessage: makeMemoryServiceMessage({id: 3, peerId: -201, senderId: 1, actionType: 'chatCreate'}),
  serviceAction: Object.freeze({actionType: 'chatCreate'}),
  typingAction: Object.freeze({actionKind: 'typing'}),
  dialog: makeMemoryDialog({peerId: 101, topMessageId: 2, flags: {pinned: true}}),
  boldEntity: makeMemoryFormatRun({runKind: EntityKind.BOLD, start: 0, len: 2})
});

runProviderModelConformance('telegram', () => createTelegramProvider(), {
  userId: 101,
  user: {
    _: 'user',
    id: 101,
    first_name: 'Alice',
    last_name: 'Vance',
    username: 'alice',
    photo: {_: 'userProfilePhoto', photo_id: '1'},
    pFlags: {contact: true, verified: true}
  },
  userStatus: {_: 'userStatusOnline', expires: 9999999999},
  userRef: {_: 'peerUser', user_id: 101},
  userFull: {_: 'userFull', id: 101, pFlags: {}},
  group: {_: 'chat', id: 201, title: 'Design Crew', pFlags: {}},
  channel: {_: 'channel', id: 301, title: 'News', pFlags: {broadcast: true}},
  textMessage: {_: 'message', id: 1, peerId: 101, fromId: 1, message: 'Hi', pFlags: {out: true, is_outgoing: true}},
  photoMedia: {
    _: 'messageMediaPhoto',
    photo: {_: 'photo', id: '1', sizes: [{_: 'photoSize', type: 'x', w: 640, h: 480}]},
    pFlags: {spoiler: true}
  },
  photoMessage: {
    _: 'message',
    id: 2,
    peerId: 101,
    fromId: 1,
    message: '',
    media: {
      _: 'messageMediaPhoto',
      photo: {_: 'photo', id: '1', sizes: [{_: 'photoSize', type: 'x', w: 640, h: 480}]},
      pFlags: {spoiler: true}
    },
    pFlags: {out: true, is_outgoing: true}
  },
  serviceMessage: {_: 'messageService', id: 3, peerId: -201, action: {_: 'messageActionChatCreate', title: 'Design Crew'}, pFlags: {}},
  serviceAction: {_: 'messageActionChatCreate', title: 'Design Crew'},
  typingAction: {_: 'sendMessageTypingAction'},
  dialog: {_: 'dialog', peerId: 101, top_message: 2, pFlags: {pinned: true}},
  boldEntity: {_: 'messageEntityBold', offset: 0, length: 2}
});

describe('memory provider vertical slice & non-TL invariants', () => {
  it('deeply freezes all entities and forbids Telegram TL keys (_, pFlags, snake_case)', () => {
    const provider = createMemoryProvider();
    const alice = provider.store.putUser({id: 101, firstName: 'Alice', lastName: 'Vance', handle: 'alice'});
    const msg = provider.receiveMessage({peerId: 101, senderId: 101, body: 'Hello', flags: {unread: true}});

    for(const entity of [alice, msg]) {
      expect(Object.isFrozen(entity)).toBe(true);
      expect(Object.isFrozen(entity.flags)).toBe(true);
      expect('_' in entity).toBe(false);
      expect('pFlags' in entity).toBe(false);
      expect(Object.keys(entity).some((k) => k.includes('_'))).toBe(false);
    }

    expect(() => { alice.firstName = 'Mallory'; }).toThrow(TypeError);
    expect(() => { msg.flags.unread = false; }).toThrow(TypeError);
  });

  it('throws loudly on unsupported domains and fails v1 validateProvider until v2 core lands', () => {
    const provider = createMemoryProvider();
    expect(provider.supports('core')).toBe(true);
    expect(provider.supports('stickers')).toBe(false);
    expect(() => provider.createService('stickers', {accountNumber: 1})).toThrow(/Memory provider does not support domain "stickers"/);
    // Documented v1 gap: v1 validateProvider requires ~590 methods across 13 core domains and all 20 model domains
    expect(() => validateProvider(provider)).toThrow(/Invalid backend model|failed contract validation/);
  });

  it('supports core slice (session, users, peers, chats, dialogs, messages, profile, settings, files) and events', async() => {
    const provider = createMemoryProvider({myId: 1});
    const ctx = Object.freeze({accountNumber: 1, all: false, ack: false});
    const session = provider.createService('session', ctx);
    const peers = provider.createService('peers', ctx);
    const dialogs = provider.createService('dialogs', ctx);
    const messages = provider.createService('messages', ctx);
    const messagesAck = provider.createService('messages', {accountNumber: 1, all: false, ack: true});
    const settings = provider.createService('settings', ctx);
    const profile = provider.createService('profile', ctx);
    const files = provider.createService('files', ctx);

    provider.store.putUser({
      id: 101,
      firstName: 'Alice',
      lastName: 'Vance',
      handle: 'alice',
      avatar: {id: 'av-101', url: 'data:image/png;base64,AA=='},
      flags: {contact: true}
    });

    const receivedEvents = [];
    const unsubs = [
      provider.events.on(BACKEND_EVENTS.HISTORY_APPEND, (e) => receivedEvents.push(['append', e.mid])),
      provider.events.on(BACKEND_EVENTS.MESSAGE_EDIT, (e) => receivedEvents.push(['edit', e.mid, e.message.body])),
      provider.events.on(BACKEND_EVENTS.HISTORY_DELETE, (e) => receivedEvents.push(['delete', [...e.msgs]])),
      provider.events.on(BACKEND_EVENTS.DIALOG_UNREAD, (e) => receivedEvents.push(['unread', e.dialog.unreadCount])),
      provider.events.on(BACKEND_EVENTS.PEER_TYPINGS, (e) => receivedEvents.push(['typing', e.peerId]))
    ];

    expect(session.peekMyId()).toBe(1);
    expect(peers.peekPeer(101)?.firstName).toBe('Alice');
    expect(await profile.loadAvatar(101)).toBe('data:image/png;base64,AA==');

    const sent = await messages.sendText({peerId: 101, text: 'Hello from memory'});
    const sentPhoto = await messages.sendFile({peerId: 101, caption: 'Snap', photo: {width: 320, height: 240}});
    const media = provider.model.message.media(sentPhoto);
    expect(provider.model.media.isPhoto(media)).toBe(true);
    expect(await files.downloadMediaURL({media})).toContain('data:image/png');

    const incoming = provider.receiveMessage({peerId: 101, senderId: 101, body: 'Reply', flags: {unread: true}});
    expect(dialogs.peekDialog(101)?.unreadCount).toBe(1);

    await messages.readHistory(101, incoming.id);
    expect(dialogs.peekDialog(101)?.unreadCount).toBe(0);

    await messages.editMessage(sent, 'Edited hello');
    expect(messages.peekMessageByPeer(101, sent.id)?.body).toBe('Edited hello');

    await messages.setTyping(101);
    await messages.deleteMessages(101, [sent.id]);
    expect(messages.peekMessageByPeer(101, sent.id)).toBeUndefined();

    await settings.setByKey('accent', 'blue');
    expect(settings.peekState().accent).toBe('blue');

    const ack = messagesAck.getHistory({peerId: 101});
    expect(ack.cached).toBe(false);
    const history = await ack.result;
    expect(history.messages.length).toBe(2);

    expect(receivedEvents).toContainEqual(['append', sent.id]);
    expect(receivedEvents).toContainEqual(['edit', sent.id, 'Edited hello']);
    expect(receivedEvents).toContainEqual(['delete', [sent.id]]);
    expect(receivedEvents).toContainEqual(['unread', 0]);
    expect(receivedEvents).toContainEqual(['typing', 101]);

    unsubs.forEach((u) => u());
  });

  it('implements generic neutral auth flow (identifier -> password -> authenticated, and pre-authenticated option)', async() => {
    const provider = createMemoryProvider({
      myId: 1,
      auth: {
        authenticated: false,
        expectedIdentifier: 'alice@memory.net',
        expectedPassword: 'secret',
        hint: 'demo hint'
      }
    });
    const auth = provider.createService('auth', {accountNumber: 1});
    const seenKinds = [];
    const unsub = auth.subscribe((step) => seenKinds.push(step.kind));

    const s0 = await auth.getStep();
    expect(s0.kind).toBe('identifier');
    expect(s0.availableMethods).toEqual([]);

    const badId = await auth.submit({stepId: s0.stepId, payload: {identifier: 'wrong'}});
    expect(badId.kind).toBe('identifier');
    expect(badId.error?.kind).toBe('invalidIdentifier');

    const s1 = await auth.submit({stepId: badId.stepId, payload: {identifier: 'alice@memory.net'}});
    expect(s1.kind).toBe('password');
    expect(s1.hint).toBe('demo hint');

    const badPw = await auth.submit({stepId: s1.stepId, payload: {password: 'nope'}});
    expect(badPw.kind).toBe('password');
    expect(badPw.error?.kind).toBe('invalidPassword');

    const s2 = await auth.submit({stepId: badPw.stepId, payload: {password: 'secret'}});
    expect(s2.kind).toBe('authenticated');
    expect(s2.userId).toBe(1);
    unsub();

    expect(seenKinds).toEqual(['identifier', 'password', 'password', 'authenticated']);

    const preAuth = createMemoryProvider({myId: 42, auth: {authenticated: true}});
    const preStep = await preAuth.createService('auth', {accountNumber: 1}).getStep();
    expect(preStep.kind).toBe('authenticated');
    expect(preStep.userId).toBe(42);
  });
});
