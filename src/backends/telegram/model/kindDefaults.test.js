import {describe, expect, it} from 'vitest';
import {
  BusinessScheduleKind,
  ChatReactionsKind,
  EmojiGroupKind,
  PaidReactionPrivacyKind
} from '@backend/model/kinds.js';
import {SearchFilterKind} from '@backend/model/input.js';
import telegramModel from './index.js';

const SENTINEL_KINDS = new Set(['unknown', 'empty', 'none']);

const ALL_KIND_FUNCTIONS = [];
for(const [domain, fns] of Object.entries(telegramModel)) {
  if(domain === 'input') continue;
  for(const [name, fn] of Object.entries(fns)) {
    if(/(^kind$|Kind$|^role$|^discardReason$)/.test(name)) {
      ALL_KIND_FUNCTIONS.push([`${domain}.${name}`, fn]);
    }
  }
}

describe('telegram model: all *Kind functions on missing/unknown input', () => {
  it('discovers all kind functions across the model', () => {
    expect(ALL_KIND_FUNCTIONS.length).toBeGreaterThanOrEqual(45);
  });

  it('never classifies missing or unknown emoji groups as EmojiGroupKind.REGULAR', () => {
    expect(telegramModel.peer.emojiGroupKind(undefined)).toBe(EmojiGroupKind.UNKNOWN);
    expect(telegramModel.peer.emojiGroupKind({})).toBe(EmojiGroupKind.UNKNOWN);
    expect(telegramModel.peer.emojiGroupKind({_: 'emojiGroupUnknown'})).toBe(EmojiGroupKind.UNKNOWN);
    expect(telegramModel.peer.emojiGroupKind(undefined)).not.toBe(EmojiGroupKind.REGULAR);
  });

  it('returns UNKNOWN for missing/unknown businessSchedule, paidPrivacy, chatReactions, and searchFilter', () => {
    for(const bad of [undefined, {}, {_: '__unknown__'}]) {
      expect(telegramModel.peer.businessScheduleKind(bad)).toBe(BusinessScheduleKind.UNKNOWN);
      expect(telegramModel.reaction.paidPrivacyKind(bad)).toBe(PaidReactionPrivacyKind.UNKNOWN);
      expect(telegramModel.reaction.chatReactionsKind(bad)).toBe(ChatReactionsKind.UNKNOWN);
      expect(telegramModel.message.searchFilterKind(bad)).toBe(SearchFilterKind.UNKNOWN);
    }
  });

  it.each(ALL_KIND_FUNCTIONS)('%s returns an explicit sentinel (unknown/empty/none) or undefined for undefined, {}, and {_: "__unknown__"}', (_label, fn) => {
    for(const input of [undefined, {}, {_: '__unknown__'}]) {
      const result = fn(input);
      expect(result === undefined || SENTINEL_KINDS.has(result)).toBe(true);
    }
  });
});
