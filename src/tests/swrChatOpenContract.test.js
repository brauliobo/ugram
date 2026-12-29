import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';
import {findHotPathManagerReadAwaits, findUiAcknowledgedReads} from '../../scripts/api-registry.mjs';

describe('chat-open SWR contract', () => {
  it('paints chrome and dialogs from snapshots without manager read awaits', () => {
    expect(findHotPathManagerReadAwaits()).toEqual([]);
    expect(findUiAcknowledgedReads()).toEqual([]);
    const input = readFileSync(resolve('src/components/chat/input.js'), 'utf8');
    const chat = readFileSync(resolve('src/components/chat/chat.js'), 'utf8');
    const dialogs = readFileSync(resolve('src/lib/appDialogsManager.js'), 'utf8');
    expect(input).toContain('readChatChromeSnapshot');
    expect(chat).toContain('applyChatPeerSnapshot');
    const bubbles = [
      readFileSync(resolve('src/components/chat/bubbles.js'), 'utf8'),
      readFileSync(resolve('src/components/chat/bubbles/historyLoader.js'), 'utf8'),
      readFileSync(resolve('src/components/chat/bubbles/peerSetup.js'), 'utf8')
    ].join('\n');
    expect(bubbles).toContain('readLocalHistoryForRequest');
    expect(bubbles).toContain('paintHistoryResult');
    expect(bubbles).toContain('attachHistorySkeleton');
    expect(dialogs).not.toContain('await wrapPromiseWithMiddleware(this.xd.preloadDialogs())');
  });
});
