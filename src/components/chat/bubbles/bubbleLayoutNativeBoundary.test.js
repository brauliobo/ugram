import fs from 'node:fs';
import path from 'node:path';

describe('prepared-message bubble layout native ownership', () => {
  it('renders the complete preview shell without Solid or generated async', () => {
    const source = fs.readFileSync(
      path.resolve('src/components/chat/bubbles/bubbleLayout.js'),
      'utf8'
    );

    expect(source).toContain('export function createBubbleLayout');
    expect(source).toContain("container.className = 'reply-markup'");
    expect(source).not.toMatch(/solid-js|renderComponent|createResource|__awaiter|<div/);
  });
});
