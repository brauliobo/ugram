import type {AvailableReaction, Reaction} from '@layer';
import {
  getActiveQuickReactions,
  getQuickReactionValue
} from '@components/vueTabs/quickReactionModel';

const reaction = (value: string, inactive?: true): AvailableReaction => ({
  _: 'availableReaction',
  pFlags: inactive ? {inactive} : {},
  reaction: value,
  title: value,
  static_icon: undefined,
  appear_animation: undefined,
  select_animation: undefined,
  activate_animation: undefined,
  effect_animation: undefined,
  around_animation: undefined,
  center_icon: undefined
});

describe('quickReactionModel', () => {
  it('filters inactive reactions without changing order', () => {
    const reactions = [reaction('👍'), reaction('❤️', true), reaction('🔥')];

    expect(getActiveQuickReactions(reactions).map(({reaction}) => reaction)).toEqual(['👍', '🔥']);
  });

  it('reads emoji defaults from manager reaction shapes', () => {
    expect(getQuickReactionValue(reaction('👍'))).toBe('👍');
    expect(getQuickReactionValue({_: 'reactionEmoji', emoticon: '🔥'} as Reaction)).toBe('🔥');
    expect(getQuickReactionValue({_: 'reactionCustomEmoji', document_id: 1} as Reaction)).toBeUndefined();
  });
});
