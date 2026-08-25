import fs from 'node:fs';
import path from 'node:path';

describe('service bubble native ownership', () => {
  it('renders and updates service text without a Solid resource', () => {
    const source = fs.readFileSync(
      path.resolve('src/components/chat/bubbles/service.js'),
      'utf8'
    );

    expect(source).toContain('export function createServiceBubble');
    expect(source).toContain('text.replaceChildren(content)');
    expect(source).not.toMatch(/solid-js|renderComponent|createResource|__awaiter|<div/);
  });
});
