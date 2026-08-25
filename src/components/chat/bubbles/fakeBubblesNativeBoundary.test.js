import fs from 'node:fs';
import path from 'node:path';

describe('fake bubbles native ownership', () => {
  it('owns preview background lifecycle without a Solid component', () => {
    const source = fs.readFileSync(
      path.resolve('src/components/chat/bubbles/fakeBubbles.js'),
      'utf8'
    );

    expect(source).toContain('export function createFakeBubbles');
    expect(source).toContain("rootScope.removeEventListener('theme_changed', applyTheme)");
    expect(source).not.toMatch(/solid-js|renderComponent|__awaiter|<ChatBackground/);
  });
});
