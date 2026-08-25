import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

describe('similar-channel native ownership', () => {
  it('keeps the browser peer renderer on the neutral native module', () => {
    const browser = readFileSync(resolve(process.cwd(), 'src/components/browser.jsx'), 'utf8');
    const native = readFileSync(resolve(process.cwd(), 'src/components/chat/similarChannelsNative.js'), 'utf8');
    expect(browser).toContain("@components/chat/similarChannelsNative");
    expect(native).not.toMatch(/solid-js|solidjs|renderComponent|wrapSolidComponent/);
    expect(native).toContain('export function SimilarPeer');
  });
});
