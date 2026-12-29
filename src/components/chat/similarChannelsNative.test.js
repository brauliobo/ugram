import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

describe('similar-channel native ownership', () => {
  it('keeps the chat bubble peer renderer on the neutral native module', () => {
    const bubbles = readFileOrBundle('src/components/chat/bubbles.js');
    const native = readFileSync(resolve(process.cwd(), 'src/components/chat/similarChannelsNative.js'), 'utf8');
    expect(bubbles).toContain("@components/chat/similarChannelsNative");
    expect(bubbles).toContain('createSimilarChannels({');
    expect(native).not.toMatch(/solid-js|solidjs|renderComponent|wrapSolidComponent/);
    expect(native).toContain('export function SimilarPeer');
  });
});
