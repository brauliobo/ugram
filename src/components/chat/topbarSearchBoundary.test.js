import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const source = readFileSync('src/components/chat/topbarSearch.js', 'utf8');

describe('chat search native boundary', () => {
  it('keeps search behavior without Solid or JSX ownership', () => {
    expect(source).not.toMatch(/solid-js|@helpers\/solid|\.jsx|createEffect|createSignal|createMemo|createRoot|<\w/);
    expect(source).toContain('createSearchController');
    expect(source).toContain('getHistoryStorageKey');
    expect(source).toContain('getParticipants');
    expect(source).toContain('setMessageId');
    expect(source).toContain('appNavigationController.pushItem');
  });
});
