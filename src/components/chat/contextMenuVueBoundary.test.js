import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

describe('chat context menu native boundary', () => {
  it('does not retain Solid or legacy hot-reload ownership', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/chat/contextMenu.js'), 'utf8');
    expect(source).not.toMatch(/solid-js|runWithHotReloadGuard|SolidJSHotReloadGuardProvider/);
    expect(source).toContain("openTranslatePopup({");
    expect(source).toContain('entry.getCopyText()');
  });
});
