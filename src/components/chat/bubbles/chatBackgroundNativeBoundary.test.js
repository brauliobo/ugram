import fs from 'node:fs';
import path from 'node:path';

describe('chat background native ownership', () => {
  it('keeps the renderer and popup preview free of Solid render ownership', () => {
    const background = fs.readFileSync(
      path.resolve('src/components/chat/bubbles/chatBackground.js'),
      'utf8'
    );
    const preview = fs.readFileSync(
      path.resolve('src/components/popups/chatPreviewBackground.js'),
      'utf8'
    );

    expect(background).toContain('export function createChatBackground');
    expect(background).not.toMatch(/solid-js|renderComponent|__awaiter|createSignal|<ChatBackground/);
    expect(preview).toContain('createChatBackground');
    expect(preview).not.toMatch(/solid-js|render\(/);
  });
});
