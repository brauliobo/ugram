import '@helpers/peerIdPolyfill';
import {describe, expect, it} from 'vitest';
import {AppReactionsManager} from '@appManagers/appReactionsManager';

function makeEmoji(emoticon) {
  return {_: 'reactionEmoji', emoticon};
}

function makeCustom(document_id) {
  return {_: 'reactionCustomEmoji', document_id};
}

function makeAvailable(reaction) {
  return {_: 'availableReaction', reaction, pFlags: {}};
}

function createManager({top, recent, available, quick, chatFull}) {
  const mgr = new AppReactionsManager();
  mgr.availableReactions = available.map(makeAvailable);
  mgr.reactions = {
    top: top.slice(),
    recent: recent.slice(),
    tags: []
  };
  mgr.getQuickReaction = () => quick;
  mgr.appProfileManager = {
    getChatFull: () => chatFull
  };
  return mgr;
}

describe('Reaction picker ordering (tdesktop LookupPossibleReactions parity)', () => {
  const available = ['👍', '👎', '❤️', '🔥', '👏', '🤯', '😱'];
  const top = [makeEmoji('🔥'), makeCustom('9001'), makeEmoji('🤯')];
  const recent = [makeEmoji('😱'), makeEmoji('👎'), makeCustom('9002')];
  const quick = makeEmoji('❤️');

  it('orders Default (non-custom chatReactionsAll) channels as quick -> top -> recent -> full (no custom)', () => {
    const mgr = createManager({
      top,
      recent,
      available,
      quick,
      chatFull: {
        _: 'channelFull',
        pFlags: {},
        available_reactions: {_: 'chatReactionsAll', pFlags: {}}
      }
    });

    const result = mgr.getAvailableReactionsForPeer((-1001).toPeerId(true), true);
    expect(result.trulyAll).toBe(true);
    expect(result.reactions.map((r) => r.emoticon || r.document_id)).toEqual([
      '❤️', '🔥', '🤯', '😱', '👎', '👍', '👏'
    ]);
  });

  it('orders chatReactionsSome by concat(top, recent, full) intersected with allowed + remaining admin custom reactions', () => {
    const mgr = createManager({
      top,
      recent,
      available,
      quick,
      chatFull: {
        _: 'channelFull',
        pFlags: {},
        available_reactions: {
          _: 'chatReactionsSome',
          reactions: [makeEmoji('👍'), makeEmoji('👎'), makeEmoji('🤯'), makeCustom('7777')]
        }
      }
    });

    // quick ('❤️') is not allowed in this channel so it is NOT forced in
    const result = mgr.getAvailableReactionsForPeer((-1002).toPeerId(true), true);
    expect(result.reactions.map((r) => r.emoticon || r.document_id)).toEqual([
      '🤯', '👎', '👍', '7777'
    ]);
  });

  it('places paid star reaction first, then quick, then top -> recent -> full when allow_custom and paid enabled', () => {
    const mgr = createManager({
      top,
      recent,
      available,
      quick,
      chatFull: {
        _: 'channelFull',
        pFlags: {paid_reactions_available: true},
        available_reactions: {_: 'chatReactionsAll', pFlags: {allow_custom: true}}
      }
    });

    const result = mgr.getAvailableReactionsForPeer((-1003).toPeerId(true), true);
    expect(result.reactions.map((r) => r._ === 'reactionPaid' ? '⭐' : (r.emoticon || r.document_id))).toEqual([
      '⭐', '❤️', '🔥', '9001', '🤯', '😱', '👎', '9002', '👍', '👏'
    ]);
  });

  it('orders private chats as quick -> top -> recent -> full', () => {
    const mgr = createManager({top, recent, available, quick, chatFull: null});
    const result = mgr.getAvailableReactionsForPeer((12345).toPeerId(), true);
    expect(result.reactions.map((r) => r.emoticon || r.document_id)).toEqual([
      '❤️', '🔥', '9001', '🤯', '😱', '👎', '9002', '👍', '👏'
    ]);
  });
});
