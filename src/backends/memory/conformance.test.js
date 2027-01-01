import {describe, expect, it} from 'vitest';
import backend, {createAccountRef, registerProvider, unregisterProvider, validateProvider} from '@backend';
import {BACKEND_EVENTS} from '@backend/contract/events';
import {BACKEND_PROVIDER_CONSTANT_FEATURES} from '@backend/constants';
import {
  AuthStateKind,
  ChatRight,
  DialogKind,
  DocumentKind,
  EntityKind,
  MediaKind,
  MessageActionKind,
  MessageKind,
  ParticipantRole,
  PeerFullKind,
  PeerKind,
  PeerRefKind,
  PeerStatusKind,
  ReplyHeaderKind,
  ReplyTargetKind,
  SearchFilterKind,
  TypingActionKind
} from '@backend/model';
import {resolveProviderModel} from '@backend/model/checked';
import {MODEL_CONTRACT, validateModel} from '@backend/model/contract';
import {FEATURE_MODEL} from '@backend/model/featureContracts';
import {buildModel} from '@backend/runtime';
import {createTelegramProvider} from '@/backends/telegram';
import host from '@/host';
import {setHistorySource} from '@/host/runtime';
import {
  createMemoryHistorySource,
  createMemoryProvider,
  makeMemoryChat,
  makeMemoryDialog,
  makeMemoryDocument,
  makeMemoryFormatRun,
  makeMemoryFullPeer,
  makeMemoryMediaEnvelope,
  makeMemoryMessage,
  makeMemoryParticipant,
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
      for(const [key, feature] of Object.entries(BACKEND_PROVIDER_CONSTANT_FEATURES)) {
        if(providerSupports(provider, feature)) expect(provider.constants).toHaveProperty(key);
      }
      expect(typeof provider.events.on).toBe('function');
      expect(provider.events.addEventListener).toBeUndefined();
      expect(provider.events.removeEventListener).toBeUndefined();
    });

    it('implements every model function of core and of its declared features', () => {
      const provider = createProvider();
      expect(validateModel(provider.model, new Set(provider.features))).toBe(provider.model);
    });

    it('implements the readers of its declared features', () => {
      const provider = createProvider();
      const {model} = provider;
      const readers = {
        'users.presence': () => expect(model.peer.statusKind(fixtures.userStatus)).toBe(PeerStatusKind.ONLINE),
        'contacts': () => expect(model.peer.isContact(fixtures.user)).toBe(true),
        'peers.badges': () => expect(model.peer.isVerified(fixtures.user)).toBe(true),
        'bots': () => expect(model.peer.isBot(fixtures.user)).toBe(false),
        'themes': () => expect(Array.isArray(model.peer.colors(fixtures.user))).toBe(true),
        'dialogs.pin': () => expect(model.dialog.isPinned(fixtures.dialog)).toBe(true),
        'dialogs.unreadMark': () => expect(model.dialog.isUnreadMark(fixtures.dialog)).toBe(false)
      };
      for(const [feature, read] of Object.entries(readers)) {
        if(providerSupports(provider, feature)) read();
      }
    });

    it('implements core neutral peer model readers consistently', () => {
      const {model} = createProvider();
      expect(model.peer.kind(fixtures.user)).toBe(PeerKind.USER);
      expect(model.peer.isUser(fixtures.user)).toBe(true);
      expect(model.peer.title(fixtures.user)).toBe('Alice Vance');
      expect(model.peer.isSelf(fixtures.user)).toBe(false);
      expect(model.peer.isUnavailable(fixtures.user)).toBe(false);
      expect(model.peer.isUnavailable(undefined)).toBe(false);
      expect(model.peer.canSend(fixtures.user)).toBe(true);
      expect(model.peer.id(fixtures.user)).toBe(fixtures.userId);
      expect(model.peer.activeUsernames(fixtures.user)).toEqual(['alice']);
      expect(model.peer.hasPhoto(fixtures.user)).toBe(true);
      expect(typeof model.peer.avatarColor(fixtures.user)).toBe('string');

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
      expect(model.message.isOut(fixtures.textMessage)).toBe(true);
      expect(model.message.isOutgoing(fixtures.textMessage)).toBe(false);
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
      expect(model.dialog.isDialog(model.input.dialogPlaceholder(101))).toBe(true);

      expect(model.entity.kind(fixtures.boldEntity)).toBe(EntityKind.BOLD);
      const created = model.entity.create(EntityKind.ITALIC, {offset: 0, length: 4});
      expect(model.entity.kind(created)).toBe(EntityKind.ITALIC);
    });

    it('implements core attachment, sender, history, typing and sign-in functions', () => {
      const {model} = createProvider();
      expect(model.media.documentKind(fixtures.video)).toBe(DocumentKind.VIDEO);
      expect(model.media.isDocument(fixtures.video)).toBe(true);
      expect(model.media.isVideo(fixtures.video)).toBe(true);
      expect(model.media.isAudio(fixtures.video)).toBe(false);
      expect(model.media.fileName(fixtures.video)).toBe('clip.mp4');
      expect(model.media.duration(fixtures.video)).toBe(7);
      expect(model.media.dimensions(fixtures.video)).toEqual({w: 320, h: 240});
      expect(model.media.previewLabel(fixtures.photoMedia)).toBe('Photo');

      expect(model.message.senderPeerId(fixtures.textMessage)).toBe(1);
      const local = model.message.buildLocal({id: 9, mid: 9, peerId: 101, fromId: 1, date: 1, text: 'local'});
      expect(model.message.isClientOnly(local)).toBe(true);
      const key = model.message.historyStorageKey({type: 'history', peerId: 101});
      expect(model.message.createHistoryStorage(key)).toMatchObject({key: 'history_101', type: 'history', count: null});

      const typing = model.input.typingAction(TypingActionKind.TYPING);
      expect(model.message.typingActionKind(typing)).toBe(TypingActionKind.TYPING);
      expect(model.auth.stateKind(model.auth.createState(AuthStateKind.SIGNED_IN))).toBe(AuthStateKind.SIGNED_IN);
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
  boldEntity: makeMemoryFormatRun({runKind: EntityKind.BOLD, start: 0, len: 2}),
  video: makeMemoryDocument({
    id: 'doc-1',
    fileName: 'clip.mp4',
    documentKind: DocumentKind.VIDEO,
    duration: 7,
    width: 320,
    height: 240
  })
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
  textMessage: {_: 'message', id: 1, peerId: 101, fromId: 1, message: 'Hi', pFlags: {out: true}},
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
  boldEntity: {_: 'messageEntityBold', offset: 0, length: 2},
  video: {
    _: 'document',
    id: '2',
    attributes: [
      {_: 'documentAttributeFilename', file_name: 'clip.mp4'},
      {_: 'documentAttributeVideo', duration: 7, w: 320, h: 240, pFlags: {}}
    ]
  }
});

describe('model of a network without a feature', () => {
  const provider = createMemoryProvider();
  const declared = new Set(provider.features);
  const model = buildModel(provider.id, resolveProviderModel(provider), declared);
  const undeclared = Object.entries(FEATURE_MODEL).filter(([feature]) => !declared.has(feature));

  it('answers every fact as the contract declares it', () => {
    const answers = {false: false, undefined: undefined, emptyList: [], lockedStory: {cantPin: true, cantDelete: true}};
    for(const [, domains] of undeclared) {
      for(const [domain, {build, ...facts}] of Object.entries(domains)) {
        for(const [answer, names] of Object.entries(facts)) {
          for(const name of names) expect(model[domain][name](), `${domain}.${name}`).toEqual(answers[answer]);
        }
      }
    }
    expect(model.peer.adminRightsKeys()).toBe(model.message.uniqueCustomEmojis());
    expect(Object.isFrozen(model.peer.adminRightsKeys())).toBe(true);
  });

  it('refuses every builder with the error services give', () => {
    for(const [feature, domains] of undeclared) {
      for(const [domain, {build = []}] of Object.entries(domains)) {
        for(const name of build) {
          expect(() => model[domain][name]()).toThrow(
            `Backend provider "memory" does not support feature "${feature}" (called model.${domain}.${name})`
          );
        }
      }
    }
  });

  it('has every function of the contract and no others', () => {
    for(const [domain, names] of Object.entries(MODEL_CONTRACT)) {
      expect(Object.keys(model[domain]).sort(), domain).toEqual([...names].sort());
    }
    expect(() => model.peer.isNoSuchThing()).toThrow(TypeError);
  });

  it('keeps the provider functions, and hands a provider with every feature its own model', () => {
    const view = buildModel(provider.id, provider.model, declared);
    expect(view.peer.title).toBe(provider.model.peer.title);
    expect(view.dialog.isPinned).toBe(provider.model.dialog.isPinned);
    const telegram = createTelegramProvider();
    expect(buildModel(telegram.id, telegram.model, new Set(telegram.features))).toBe(telegram.model);
  });

  it('refuses a provider that implements a feature it does not declare', () => {
    const telegram = createTelegramProvider();
    const features = telegram.features.filter((feature) => feature !== 'forums');
    expect(() => validateProvider({...telegram, features})).toThrow(/functions of undeclared features:[\s\S]*peer\.isForumTabs \(feature "forums"\)/);
  });

  it('answers the questions every network has', () => {
    const group = makeMemoryChat({id: 201, title: 'Design Crew', flags: {left: true}});
    const member = makeMemoryParticipant({peerId: 101});
    expect(model.peer.isLeft(group)).toBe(true);
    expect(model.peer.isLikeGroup(group)).toBe(true);
    expect(model.peer.hasRights(makeMemoryChat({id: 202}), ChatRight.SEND_MESSAGES)).toBe(true);
    expect(model.participant.peerId(member)).toBe(101);
    expect(model.participant.role(member)).toBe(ParticipantRole.MEMBER);
    expect(model.participant.isAdmin(member)).toBe(false);
    const replyTo = model.input.replyTarget({kind: ReplyTargetKind.MESSAGE, replyToMsgId: 5});
    expect(model.message.replyHeaderKind(replyTo)).toBe(ReplyHeaderKind.MESSAGE);
    expect(model.message.isEmptySearchFilter(model.input.searchFilter(SearchFilterKind.EMPTY))).toBe(true);
    expect(model.message.isEmptySearchFilter(model.input.searchFilter(SearchFilterKind.PINNED))).toBe(false);
    expect(model.message.serverId(7)).toBe(7);
    const photo = makeMemoryPhoto({id: 'ph-1', width: 640, height: 480, url: 'data:image/png;base64,YWJj'});
    expect(model.media.choosePhotoSize(photo)).toMatchObject({w: 640, h: 480});
    const {location} = model.media.photoDownloadOptions(photo);
    expect(model.media.fileLocationKind(location)).toBe('photo');
    expect(model.media.downloadDetails({location}).url).toBe(photo.url);
  });
});

describe('memory provider vertical slice & non-TL invariants', () => {
  it('isolates messages and live events across providers with identical account, peer and message ids', async({onTestFinished}) => {
    function connect(id) {
      const provider = registerProvider(createMemoryProvider({id}));
      onTestFinished(() => unregisterProvider(id));
      provider.store.putUser({id: 2, firstName: 'Bob'});
      const view = backend.for(createAccountRef({providerId: id, accountId: 1}));
      const received = [];
      onTestFinished(view.events.on(BACKEND_EVENTS.HISTORY_APPEND, ({message}) => {
        received.push(view.model.message.text(message));
      }));
      return {view, received};
    }

    const first  = connect('first');
    const second = connect('second');
    await first.view.messages.sendText({peerId: 2, text: 'One'});
    await second.view.messages.sendText({peerId: 2, text: 'Two'});
    const changed = [];
    const off = first.view.dialogs.subscribe(({peerId}) => changed.push(peerId));
    await first.view.dialogs.setPinned({peerId: 2, pinned: true});
    off();
    await first.view.dialogs.setUnreadMark({peerId: 2, unread: true});
    expect(changed).toEqual([2]);
    expect(first.view.model.dialog.isPinned(first.view.dialogs.peekAll()[2])).toBe(true);
    expect(second.view.model.dialog.isPinned(second.view.dialogs.peek(2))).toBe(false);
    expect(first.view.model.dialog.isUnreadMark(first.view.dialogs.peek(2))).toBe(true);
    expect(second.view.model.dialog.isUnreadMark(second.view.dialogs.peek(2))).toBe(false);

    for(const [{view, received}, text] of [[first, 'One'], [second, 'Two']]) {
      const {messages} = await view.messages.getHistory({peerId: 2});
      expect(messages.map((message) => view.model.message.text(message))).toEqual([text]);
      expect(received).toEqual([text]);
    }
  });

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

  it('registers with its declared features and rejects unsupported domains', () => {
    const provider = createMemoryProvider();
    expect(provider.supports('core')).toBe(true);
    expect(provider.supports('stickers')).toBe(false);
    expect(() => provider.createService('stickers', {accountNumber: 1})).toThrow(/Memory provider does not support domain "stickers"/);
    validateProvider(provider);
  });

  function connectMemory(onTestFinished, options = {}) {
    const provider = registerProvider(createMemoryProvider(options));
    onTestFinished(() => unregisterProvider(provider.id));
    const view = backend.for(createAccountRef({providerId: provider.id, accountId: 1}));
    return {provider, view};
  }

  it('keeps the dialog and history in sync for local and remote changes', async({onTestFinished}) => {
    const {provider, view: {messages, dialogs, events}} = connectMemory(onTestFinished);
    const changes = [];
    expect(provider.events.dispatch).toBeUndefined();
    expect(events.dispatch).toBeUndefined();
    const replacements = [];
    const edits = [];
    const deletions = [];
    createMemoryHistorySource(provider.store).subscribeStorages((peerId) => changes.push(peerId));
    events.on(BACKEND_EVENTS.MESSAGE_SENT, (event) => replacements.push(event));
    events.on(BACKEND_EVENTS.MESSAGE_EDIT, ({message}) => edits.push(message.body));
    events.on(BACKEND_EVENTS.HISTORY_DELETE, ({msgs}) => deletions.push([...msgs]));

    const peerId = 101;
    const sent = await messages.sendText({peerId, text: 'First'});
    const reply = provider.receiveMessage({peerId, senderId: peerId, body: 'Second', flags: {unread: true}});
    expect(replacements).toEqual([]);
    await messages.edit({peerId, messageId: sent.id, text: 'Edited'});
    provider.receiveEdit(peerId, reply.id, 'Updated');
    expect(edits).toEqual(['Edited', 'Updated']);
    expect(messages.peek(peerId, reply.id).body).toBe('Updated');
    expect(dialogs.peek(peerId).unreadCount).toBe(1);
    provider.receiveDelete(peerId, [reply.id, reply.id]);
    expect(dialogs.peek(peerId)).toMatchObject({topMessageId: sent.id, unreadCount: 0});
    await messages.delete({peerId, messageIds: [sent.id, reply.id]});
    expect(dialogs.peek(peerId).topMessageId).toBe(0);
    expect(deletions).toEqual([[reply.id], [sent.id]]);
    expect(changes).toEqual(Array(6).fill(peerId));
  });

  it('sends every attachment in order with the original bytes and one caption', async({onTestFinished}) => {
    const {view: {messages, model, files, events}} = connectMemory(onTestFinished);
    const appended = [];
    onTestFinished(events.on(BACKEND_EVENTS.HISTORY_APPEND, ({message}) => appended.push(message)));
    const photo = new File(['abc'], 'photo.png', {type: 'image/png'});
    const note = new File(['xyz'], 'note.txt', {type: 'text/plain'});
    await messages.sendMedia({
      peerId: 101,
      isMedia: true,
      caption: 'Caption',
      entities: [makeMemoryFormatRun({runKind: EntityKind.BOLD, start: 0, len: 7})],
      files: [{file: photo, width: 50, height: 30, spoiler: true}, {file: note}]
    });
    expect(appended.map(model.message.text)).toEqual(['Caption', '']);
    const [first, second] = appended;
    const image = model.message.media(first);
    const document = model.message.media(second);
    expect(model.media.isPhoto(image)).toBe(true);
    expect(model.media.dimensions(image)).toEqual({w: 50, h: 30});
    expect(model.media.isSpoiler(model.message.contentDetails(first).media)).toBe(true);
    expect(model.message.contentDetails(first).entities[0].kind).toBe(EntityKind.BOLD);
    expect(model.message.contentDetails(second).entities).toEqual([]);
    expect(model.media.documentKind(document)).toBe(DocumentKind.FILE);
    expect(model.media.fileName(document)).toBe('note.txt');
    expect(await files.getMediaUrl({media: image})).toBe('data:image/png;base64,YWJj');
    expect(await files.download({media: document})).toBe('data:text/plain;base64,eHl6');
    expect((await messages.getHistory({peerId: 101})).messages).toEqual([second, first]);
    const resent = await messages.sendMedia({peerId: 101, files: [{file: document}]});
    expect(model.message.media(resent)).toBe(document);
    const asFile = await messages.sendMedia({peerId: 101, files: [{file: photo}]});
    expect(model.media.documentKind(model.message.media(asFile))).toBe(DocumentKind.FILE);
    await expect(messages.sendMedia({peerId: 101, files: [{file: note}, {}]})).rejects.toThrow(TypeError);
    expect(appended).toHaveLength(4);
  });

  it('keeps voice notes and round videos distinct from photos', async({onTestFinished}) => {
    const {view: {messages, model}} = connectMemory(onTestFinished);
    const voice = await messages.sendMedia({
      peerId: 101, isMedia: true, isVoiceMessage: true, duration: 4,
      files: [{file: new Blob(['voice'], {type: 'audio/ogg'})}]
    });
    const round = await messages.sendMedia({
      peerId: 101, isMedia: true, isRoundMessage: true, duration: 6, width: 400, height: 400,
      files: [{file: new Blob(['video'], {type: 'video/mp4'})}]
    });
    expect(model.media.isVoice(model.message.contentDetails(voice).media)).toBe(true);
    expect(model.message.mediaDuration(voice)).toBe(4);
    expect(model.media.isRound(model.message.contentDetails(round).media)).toBe(true);
    expect(model.message.mediaDuration(round)).toBe(6);
    expect(model.media.dimensions(model.message.media(round))).toEqual({w: 400, h: 400});
    const [audio, video] = await messages.sendMedia({
      peerId: 101,
      isMedia: true,
      files: [
        {file: new Blob(['audio'], {type: 'audio/mpeg'}), duration: 8},
        {file: new Blob(['video'], {type: 'video/mp4'}), duration: 9}
      ]
    });
    expect(model.media.documentKind(model.message.media(audio))).toBe(DocumentKind.AUDIO);
    expect(model.media.documentKind(model.message.media(video))).toBe(DocumentKind.VIDEO);
    expect(model.message.mediaDuration(video)).toBe(9);
  });

  it('supports core slice (session, users, peers, chats, dialogs, messages, profile, files) and events', async() => {
    const provider = createMemoryProvider({myId: 1});
    const ctx = Object.freeze({accountNumber: 1, all: false});
    const session = provider.createService('session', ctx);
    const peers = provider.createService('peers', ctx);
    const dialogs = provider.createService('dialogs', ctx);
    const messages = provider.createService('messages', ctx);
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
    expect(peers.peek(101)?.firstName).toBe('Alice');
    expect(await profile.downloadAvatar({peerId: 101})).toBe('data:image/png;base64,AA==');

    const sent = await messages.sendText({peerId: 101, text: 'Hello from memory'});
    const file = new Blob(['photo'], {type: 'image/png'});
    const sentPhoto = await messages.sendMedia({peerId: 101, isMedia: true, caption: 'Snap', files: [{file}]});
    const media = provider.model.message.media(sentPhoto);
    expect(provider.model.media.isPhoto(media)).toBe(true);
    expect(await files.getMediaUrl({media})).toContain('data:image/png');

    const incoming = provider.receiveMessage({peerId: 101, senderId: 101, body: 'Reply', flags: {unread: true}});
    expect(dialogs.peek(101)?.unreadCount).toBe(1);

    const isUnread = async(peerId) => provider.model.message.isUnread(await messages.get({peerId, messageId: incoming.id}));
    expect(await isUnread(101)).toBe(true);
    expect(await isUnread(102)).toBe(false);
    await messages.markRead({peerId: 101, maxMessageId: incoming.id});
    expect(await isUnread(101)).toBe(false);
    expect(dialogs.peek(101)?.unreadCount).toBe(0);

    await messages.edit({peerId: 101, messageId: sent.id, text: 'Edited hello'});
    expect(messages.peek(101, sent.id)?.body).toBe('Edited hello');

    await messages.setTyping({peerId: 101});
    await messages.delete({peerId: 101, messageIds: [sent.id]});
    expect(messages.peek(101, sent.id)).toBeUndefined();

    const history = await messages.getHistory({peerId: 101});
    expect(history.messages.length).toBe(2);

    expect(receivedEvents).toContainEqual(['append', sent.id]);
    expect(receivedEvents).toContainEqual(['edit', sent.id, 'Edited hello']);
    expect(receivedEvents).toContainEqual(['delete', [sent.id]]);
    expect(receivedEvents).toContainEqual(['unread', 0]);
    expect(receivedEvents).toContainEqual(['typing', 101]);

    const users = provider.createService('users', ctx);
    await users.setOnline(true);
    expect((await users.getSelf()).status).toBe('online');
    await users.setOnline(false);
    expect((await users.getSelf()).status).toBe('offline');

    const chats = provider.createService('chats', ctx);
    const {peerId, missingInvitees} = await chats.create({title: 'Group', memberIds: [101, 102]});
    expect(missingInvitees).toMatchObject([{peerId: 102}]);
    expect((await chats.getParticipant(peerId, 1)).role).toBe(ParticipantRole.CREATOR);
    expect(await chats.addMembers({peerId, memberIds: [101, 101, 102]})).toMatchObject([{peerId: 102}]);
    const page = await chats.getParticipants({peerId, offset: 1, limit: 1});
    expect(page).toMatchObject({count: 2, participants: [{peerId: 101, role: ParticipantRole.MEMBER}]});
    await chats.leave(peerId);
    expect(dialogs.peek(peerId)).toBeUndefined();
    expect((await chats.getParticipants({peerId})).count).toBe(1);

    unsubs.forEach((u) => u());
  });

  it('publishes sign-out to auth subscribers and stays signed out when auth restarts', async({onTestFinished}) => {
    const {view} = connectMemory(onTestFinished, {auth: {authenticated: true}});
    const steps = [];
    onTestFinished(view.auth.subscribe((step) => steps.push(step)));
    expect((await view.auth.getStep()).kind).toBe('authenticated');
    await view.session.logOut();
    const signedOut = await view.auth.getStep();
    expect(signedOut.kind).toBe('identifier');
    expect(steps).toEqual([signedOut]);
    expect((await view.auth.start()).kind).toBe('identifier');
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

    expect(await auth.submit({stepId: s1.stepId, payload: {password: 'secret'}})).toBe(badPw);
    expect(await auth.requestAction({stepId: s1.stepId, action: 'cancel'})).toBe(badPw);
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

  it('supplies host.history with a memory history source without Telegram runtime', async() => {
    const provider = createMemoryProvider({myId: 1});
    setHistorySource(createMemoryHistorySource(provider.store));
    try {
      provider.store.putUser({id: 101, firstName: 'Alice', flags: {contact: true}});
      const sent = await provider.createService('messages', {accountNumber: 1}).sendText({peerId: 101, text: 'Memory hello'});
      const storageEvents = [];
      const dialogEvents = [];
      const unsubStorages = host.history.subscribeStorages((peerId) => storageEvents.push(peerId));
      const unsubDialogs = host.history.subscribeDialogLists((peerId) => dialogEvents.push(peerId));

      const storageKey = host.history.peekStorageKey(101);
      expect(host.history.peekStorages()).toBe(provider.store.messagesByPeer);
      expect(host.history.peekStorageMessages(storageKey).get(sent.id)?.body).toBe('Memory hello');
      expect(host.history.peekMessageFromStorage(storageKey, sent.id)?.body).toBe('Memory hello');
      expect(host.history.peekDialogLists()[0]).toHaveLength(1);

      provider.receiveMessage({peerId: 101, senderId: 101, body: 'Memory reply'});
      expect(storageEvents).toContain(101);
      expect(dialogEvents).toContain(101);

      unsubStorages();
      unsubDialogs();
    } finally {
      setHistorySource(null);
    }
  });
});
