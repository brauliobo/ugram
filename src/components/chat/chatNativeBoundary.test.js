import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

describe('chat lifecycle native boundary', () => {
  it('keeps chat lifecycle free of Solid and legacy VDOM ownership', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/chat/chat.js'), 'utf8');
    expect(source).not.toMatch(/solid-js|@helpers\/solid|createRoot|createEffect|createMemo|createSignal|onCleanup|SolidJSHotReloadGuardProvider/);
    expect(source).toContain('createValueSignal');
    expect(source).toContain('getFullPeerAccessor');
    expect(source).toContain('getHistoryStorage');
  });
});
