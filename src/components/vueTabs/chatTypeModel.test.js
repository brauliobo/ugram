import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {
  canApplyChatType,
  createChatTypeController,
  createChatTypeUsernameController,
  getChatTypeChanges,
  getChatUsernames,
  getUsernameStatusMeta,
  hasChatTypeChanges,
  hasCollectibleUsernames,
  isJoinRequestVisible,
  needsLegacyGroupMigration,
  normalizeChatTypeUsername
} from '@components/vueTabs/chatTypeModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

const original = {
  visibility: 'private',
  username: '',
  joinToSend: false,
  joinRequest: false,
  noForwards: false
};

describe('chatTypeModel', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('isolates visibility, approval, and forwarding changes', () => {
    const changes = getChatTypeChanges({
      ...original,
      visibility: 'public',
      username: 'news',
      joinRequest: true,
      noForwards: true
    }, original);
    expect(changes).toEqual({privacy: true, joinToSend: false, joinRequest: true, noForwards: true});
    expect(hasChatTypeChanges({...original}, original)).toBe(false);
    expect(hasChatTypeChanges({...original, joinToSend: true}, original)).toBe(true);
  });

  it('matches the join-request visibility rules', () => {
    expect(isJoinRequestVisible(true, undefined, 'private', false)).toBe(true);
    expect(isJoinRequestVisible(false, 12, 'public', false)).toBe(false);
    expect(isJoinRequestVisible(false, 12, 'public', true)).toBe(true);
    expect(isJoinRequestVisible(false, undefined, 'public', false)).toBe(true);
    expect(isJoinRequestVisible(false, undefined, 'private', false)).toBe(false);
  });

  it('normalizes the username input head and leading @', () => {
    expect(normalizeChatTypeUsername('t.me/news')).toBe('news');
    expect(normalizeChatTypeUsername('https://t.me/news')).toBe('news');
    expect(normalizeChatTypeUsername('@news')).toBe('news');
    expect(normalizeChatTypeUsername('news')).toBe('news');
  });

  it('only requires migration for channel-backed settings on basic groups', () => {
    const chat = {_: 'chat'};
    expect(needsLegacyGroupMigration(chat, false, {privacy: true, joinToSend: false, joinRequest: false})).toBe(true);
    expect(needsLegacyGroupMigration(chat, false, {privacy: false, joinToSend: true, joinRequest: false})).toBe(true);
    expect(needsLegacyGroupMigration(chat, false, {privacy: false, joinToSend: false, joinRequest: true})).toBe(true);
    expect(needsLegacyGroupMigration(chat, false, {privacy: false, joinToSend: false, joinRequest: false})).toBe(false);
    expect(needsLegacyGroupMigration({_: 'channel'}, true, {privacy: true, joinToSend: false, joinRequest: false})).toBe(false);
  });

  it('extracts collectible Fragment usernames and blocks apply on invalid/checking username', () => {
    const usernames = getChatUsernames({
      _: 'channel',
      usernames: [
        {_: 'username', username: 'mainhandle', pFlags: {editable: true, active: true}},
        {_: 'username', username: 'collectible', pFlags: {active: false}}
      ]
    });
    expect(usernames).toEqual([
      {username: 'mainhandle', editable: true, active: true},
      {username: 'collectible', editable: false, active: false}
    ]);
    expect(hasCollectibleUsernames(usernames)).toBe(true);
    expect(hasCollectibleUsernames([{username: 'onlyeditable', editable: true, active: true}])).toBe(false);

    const draft = {...original, visibility: 'public', username: 'valid_name'};
    expect(canApplyChatType({isReady: true, isSaving: false, draft, original, usernameStatus: 'checking'})).toBe(false);
    expect(canApplyChatType({isReady: true, isSaving: false, draft, original, usernameStatus: 'taken'})).toBe(false);
    expect(canApplyChatType({isReady: true, isSaving: false, draft, original, usernameStatus: 'invalid'})).toBe(false);
    expect(canApplyChatType({isReady: true, isSaving: false, draft, original, usernameStatus: 'purchasable'})).toBe(false);
    expect(canApplyChatType({isReady: true, isSaving: false, draft, original, usernameStatus: 'available'})).toBe(true);
  });

  it('debounces live username checks, ignores stale responses, and maps statuses', async() => {
    vi.useFakeTimers();
    let resolveFirst;
    const checkUsername = vi.fn()
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveFirst = resolve;
      }))
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce({type: 'USERNAME_PURCHASE_AVAILABLE'});

    const checker = createChatTypeUsernameController({
      originalValue: 'current_name',
      debounceMs: 150,
      checkUsername
    });

    checker.setValue('ab');
    expect(checker.getSnapshot().status).toBe('invalid');
    expect(getUsernameStatusMeta(checker.getSnapshot())).toMatchObject({langKey: 'Link.Invalid', tone: 'error'});

    checker.setValue('first_valid');
    expect(checker.getSnapshot().status).toBe('checking');
    expect(getUsernameStatusMeta(checker.getSnapshot())).toMatchObject({langKey: 'CreateBot.Username.Checking', tone: 'neutral'});
    await vi.advanceTimersByTimeAsync(150);
    expect(checkUsername).toHaveBeenCalledWith('first_valid');

    // Type a second value before the first resolves: stale result must be ignored
    checker.setValue('second_valid');
    await vi.advanceTimersByTimeAsync(150);
    resolveFirst(true);
    await Promise.resolve();
    expect(checker.getSnapshot()).toMatchObject({value: 'second_valid', status: 'taken', valid: false});

    checker.setValue('fragment_name');
    await vi.advanceTimersByTimeAsync(150);
    expect(checker.getSnapshot()).toMatchObject({status: 'purchasable', valid: false});
    expect(getUsernameStatusMeta(checker.getSnapshot())).toMatchObject({purchasable: true, tone: 'error'});

    checker.setValue('current_name');
    expect(checker.getSnapshot()).toMatchObject({status: 'neutral', valid: true});
    checker.dispose();
  });

  it('loads chat, toggles and reorders Fragment collectibles, and saves cleanly', async() => {
    const confirm = vi.fn(async() => {});
    const close = vi.fn();
    const onError = vi.fn();
    const toggleUsername = vi.fn(async() => true);
    const reorderUsernames = vi.fn(async() => true);
    const updateUsername = vi.fn(async() => {});
    const checkUsername = vi.fn(async() => true);

    const controller = createChatTypeController({
      payload: {
        chatId: 42,
        chatFull: {
          _: 'channelFull',
          exported_invite: {_: 'chatInviteExported', link: 'https://t.me/+abc'}
        }
      },
      managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}, users: {...__m.appUsernamesManager}}); return __m; })({
        appChatsManager: {
          getChat: vi.fn(async() => ({
            _: 'channel',
            id: 42,
            pFlags: {},
            usernames: [
              {_: 'username', username: 'alpha', pFlags: {editable: true, active: true}},
              {_: 'username', username: 'frag1', pFlags: {active: false}},
              {_: 'username', username: 'frag2', pFlags: {active: true}}
            ]
          })),
          isBroadcast: vi.fn(async() => true),
          checkUsername,
          updateUsername,
          makeChannelPrivate: vi.fn(),
          migrateChat: vi.fn(),
          toggleJoinToSend: vi.fn(),
          toggleJoinRequest: vi.fn()
        },
        appProfileManager: {
          getChatInviteLink: vi.fn(async() => 'https://t.me/+revoked'),
          toggleNoForwards: vi.fn(async() => {})
        },
        appUsernamesManager: {
          toggleUsername,
          reorderUsernames
        }
      }),
      confirm,
      close,
      onError,
      debounceMs: 0
    });

    await controller.load();
    expect(controller.getSnapshot().isReady).toBe(true);
    expect(controller.getSnapshot().visibility).toBe('public');
    expect(controller.getSnapshot().hasCollectibles).toBe(true);

    // Toggle inactive collectible -> active
    const collectible = controller.getSnapshot().usernames[1];
    expect(await controller.toggleCollectibleUsername(collectible)).toBe(true);
    expect(toggleUsername).toHaveBeenCalledWith({peerId: -42, username: 'frag1', active: true});
    expect(controller.getSnapshot().usernames[1].active).toBe(true);

    // Reorder active collectibles
    expect(await controller.moveCollectibleUsername(2, -1)).toBe(true);
    expect(reorderUsernames).toHaveBeenCalledWith({peerId: -42, order: ['alpha', 'frag2', 'frag1']});

    // Update editable username and save
    controller.setUsername('new_public_handle');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(controller.getSnapshot().usernameSnapshot.status).toBe('available');
    expect(controller.getSnapshot().canApply).toBe(true);
    expect(await controller.save()).toBe(true);
    expect(updateUsername).toHaveBeenCalledWith(42, 'new_public_handle');
    expect(close).toHaveBeenCalledOnce();
    expect(onError).not.toHaveBeenCalled();

    controller.dispose();
  });

  it('compiles ChatTypeTab.vue as Pure Vapor + Pug with zero template errors', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/vueTabs/ChatTypeTab.vue'), 'utf8');
    const {descriptor, errors} = parse(source, {filename: 'ChatTypeTab.vue'});
    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template?.lang).toBe('pug');
    expect(compileScript(descriptor, {id: 'chat-type-tab'}).content).toBeTruthy();
    const tpl = compileTemplate({
      source: descriptor.template.content,
      filename: 'ChatTypeTab.vue',
      id: 'chat-type-tab',
      preprocessLang: 'pug',
      compilerOptions: {mode: 'module', vapor: true}
    });
    expect(tpl.errors).toEqual([]);
  });
});
