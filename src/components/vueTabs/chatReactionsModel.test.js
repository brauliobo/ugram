import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {ChatReactionsKind} from '@backend/model';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {
  DEFAULT_MAX_REACTIONS_LIMIT,
  clampReactionsLimit,
  createChatReactionsController,
  getInitialChatReactions,
  getInitialReactionSettings,
  getReactionArtworkDoc
} from '@components/vueTabs/chatReactionsModel';

function available(reaction, extras = {}) {
  return {reaction, title: reaction, pFlags: {}, ...extras};
}

describe('chatReactionsModel', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('normalizes community defaults and tracks selected emoji', () => {
    expect(getInitialChatReactions({_: 'communityFull'})).toEqual({_: 'chatReactionsNone'});
    const controller = createChatReactionsController(
      {_: 'chatReactionsSome', reactions: [{_: 'reactionEmoji', emoticon: '👍'}]},
      [available('👍'), available('🔥')],
      false,
      vi.fn()
    );
    expect(controller.getSelectedEmoticons()).toEqual(new Set(['👍']));
    controller.toggleEmoticon('🔥', true);
    expect(controller.getSelectedEmoticons()).toEqual(new Set(['👍', '🔥']));
    expect(controller.hasChanges()).toBe(true);
    controller.dispose();
  });

  it('supports broadcast enable/disable and saves only changed state', async() => {
    const saves = [];
    const controller = createChatReactionsController(
      {_: 'chatReactionsNone'},
      [available('👍'), available('🔥')],
      true,
      (reactions) => saves.push(reactions)
    );
    expect(await controller.save()).toBe(false);
    controller.setBroadcastEnabled(true);
    expect(controller.getSelectedEmoticons()).toEqual(new Set(['👍', '🔥']));
    expect(await controller.save()).toBe(true);
    expect(saves[0]).toMatchObject({_: 'chatReactionsSome'});
    controller.setBroadcastEnabled(false);
    await controller.save();
    expect(saves[1]).toEqual({_: 'chatReactionsNone'});
    controller.dispose();
  });

  it('extracts initial reaction settings, clamps limits, and resolves artwork docs', () => {
    const settings = getInitialReactionSettings({
      _: 'channelFull',
      available_reactions: {_: 'chatReactionsAll', pFlags: {allow_custom: true}},
      reactions_limit: 5,
      boosts_applied: 3,
      pFlags: {paid_reactions_available: true}
    }, true);
    expect(settings).toEqual({
      availableReactions: {_: 'chatReactionsAll', pFlags: {allow_custom: true}},
      allowCustom: true,
      paidEnabled: true,
      reactionsLimit: 5,
      hasExplicitLimit: true,
      boostsApplied: 3,
      maxReactionsLimit: DEFAULT_MAX_REACTIONS_LIMIT
    });

    expect(clampReactionsLimit(0)).toBe(11);
    expect(clampReactionsLimit(1)).toBe(1);
    expect(clampReactionsLimit(99)).toBe(11);

    const staticDoc = {_: 'document', id: '1'};
    const selectDoc = {_: 'document', id: '2'};
    expect(getReactionArtworkDoc(available('👍', {static_icon: staticDoc, select_animation: selectDoc}))).toBe(staticDoc);
    expect(getReactionArtworkDoc(available('👍', {select_animation: selectDoc}))).toBe(selectDoc);
    expect(getReactionArtworkDoc(available('👍'))).toBeUndefined();
  });

  it('supports allow_custom toggle and preserves custom emoji reactions inside chatReactionsSome', async() => {
    const saveReactions = vi.fn(async() => {});
    const controller = createChatReactionsController(
      {
        _: 'chatReactionsSome',
        reactions: [
          {_: 'reactionEmoji', emoticon: '👍'},
          {_: 'reactionCustomEmoji', document_id: '9001'}
        ]
      },
      [available('👍'), available('🔥')],
      false,
      saveReactions
    );

    expect(controller.getCustomReactionIds()).toEqual(['9001']);
    controller.toggleEmoticon('🔥', true);
    expect(await controller.save()).toBe(true);
    expect(saveReactions).toHaveBeenLastCalledWith({
      _: 'chatReactionsSome',
      reactions: [
        {_: 'reactionEmoji', emoticon: '👍'},
        {_: 'reactionEmoji', emoticon: '🔥'},
        {_: 'reactionCustomEmoji', document_id: '9001'}
      ]
    });

    controller.setMode(ChatReactionsKind.ALL);
    expect(controller.isAllowCustom()).toBe(true);
    controller.setAllowCustom(false);
    expect(controller.isAllowCustom()).toBe(false);
    expect(await controller.save()).toBe(true);
    expect(saveReactions).toHaveBeenLastCalledWith({
      _: 'chatReactionsAll',
      pFlags: {}
    });
    controller.dispose();
  });

  it('persists paid_enabled and reactions_limit for broadcast channels and surfaces save errors', async() => {
    const saveReactions = vi.fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('RPC_ERROR'));
    const onError = vi.fn();

    const controller = createChatReactionsController(
      {_: 'chatReactionsNone'},
      [available('👍'), available('🔥')],
      true,
      saveReactions,
      {
        initialPaidEnabled: false,
        initialReactionsLimit: 6,
        hasExplicitLimit: true,
        supportsExtendedOptions: true,
        onError
      }
    );

    // Enabling paid reactions on a channel automatically enables reactions if currently off
    controller.setPaidEnabled(true);
    controller.setReactionsLimit(8);
    expect(controller.getSnapshot().mode).toBe(ChatReactionsKind.SOME);
    expect(controller.getSnapshot().paidEnabled).toBe(true);
    expect(controller.getSnapshot().reactionsLimit).toBe(8);
    expect(await controller.save()).toBe(true);
    expect(saveReactions).toHaveBeenLastCalledWith(
      {
        _: 'chatReactionsSome',
        reactions: [
          {_: 'reactionEmoji', emoticon: '👍'},
          {_: 'reactionEmoji', emoticon: '🔥'}
        ]
      },
      {paidEnabled: true, reactionsLimit: 8}
    );

    // Second save fails -> invokes onError and keeps hasChanges true for retry
    controller.setReactionsLimit(3);
    expect(await controller.save()).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(controller.hasChanges()).toBe(true);
    controller.dispose();
  });

  it('auto-saves responsively via scheduleSave and cancels pending timer on explicit save', async() => {
    vi.useFakeTimers();
    const saveReactions = vi.fn(async() => {});
    const controller = createChatReactionsController(
      {_: 'chatReactionsNone'},
      [available('👍')],
      false,
      saveReactions,
      {autoSaveMs: 300}
    );

    controller.setMode(ChatReactionsKind.ALL);
    controller.scheduleSave();
    await vi.advanceTimersByTimeAsync(300);
    expect(saveReactions).toHaveBeenCalledTimes(1);

    controller.setMode(ChatReactionsKind.NONE);
    controller.scheduleSave();
    expect(await controller.save()).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(saveReactions).toHaveBeenCalledTimes(2);
    controller.dispose();
  });

  it('compiles ChatReactionsTab.vue as Pure Vapor + Pug with zero template errors', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/vueTabs/ChatReactionsTab.vue'), 'utf8');
    const {descriptor, errors} = parse(source, {filename: 'ChatReactionsTab.vue'});
    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template?.lang).toBe('pug');
    expect(compileScript(descriptor, {id: 'chat-reactions-tab'}).content).toBeTruthy();
    const tpl = compileTemplate({
      source: descriptor.template.content,
      filename: 'ChatReactionsTab.vue',
      id: 'chat-reactions-tab',
      preprocessLang: 'pug',
      compilerOptions: {mode: 'module', vapor: true}
    });
    expect(tpl.errors).toEqual([]);
  });
});
