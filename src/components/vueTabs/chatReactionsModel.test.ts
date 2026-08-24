import type {AvailableReaction, ChatReactions} from '@layer';
import {createChatReactionsController, getInitialChatReactions} from '@components/vueTabs/chatReactionsModel';

function available(reaction: string): AvailableReaction {
  return {reaction, title: reaction, pFlags: {}} as AvailableReaction;
}

describe('chatReactionsModel', () => {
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
  });

  it('supports broadcast enable/disable and saves only changed state', async() => {
    const saves: ChatReactions[] = [];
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
  });
});
