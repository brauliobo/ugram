import {describe, expect, it} from 'vitest';
import {getActiveQuickReactions, getQuickReactionValue} from '@components/vueTabs/quickReactionModel';

function reaction(value, inactive = false) {
  return {
    _: 'availableReaction',
    pFlags: inactive ? {inactive: true} : {},
    reaction: value,
    title: value
  };
}

describe('quickReactionModel', () => {
  it('filters inactive reactions without changing order', () => {
    const reactions = [reaction('👍'), reaction('❤️', true), reaction('🔥')];
    expect(getActiveQuickReactions(reactions).map(({reaction: value}) => value)).toEqual(['👍', '🔥']);
  });

  it('reads emoji defaults and tolerates an absent manager value', () => {
    expect(getQuickReactionValue(reaction('👍'))).toBe('👍');
    expect(getQuickReactionValue({_: 'reactionEmoji', emoticon: '🔥'})).toBe('🔥');
    expect(getQuickReactionValue({_: 'reactionCustomEmoji', document_id: 1})).toBeUndefined();
    expect(getQuickReactionValue(undefined)).toBeUndefined();
  });
});
