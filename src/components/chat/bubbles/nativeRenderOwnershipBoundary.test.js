import fs from 'node:fs';
import path from 'node:path';

const read = (relativePath) => fs.readFileSync(path.resolve(relativePath), 'utf8');

describe('chat bubble native render ownership', () => {
  it('keeps active story, giveaway, similar-channel, and spoiler owners outside Solid', () => {
    const bubbles = read('src/components/chat/bubbles.js');
    const owners = [
      'src/components/chat/bubbles/sessionAvatarElement.js',
      'src/components/chat/giveawayNative.js',
      'src/components/chat/similarChannelsNative.js',
      'src/components/messageSpoilerOverlay/native.js'
    ].map(read).join('\n');

    expect(bubbles).toContain('createGiveaway({');
    expect(bubbles).toContain('createSimilarChannels({');
    expect(bubbles).toContain('createNativeMessageSpoilerOverlay({');
    expect(bubbles).toContain('createStoryMediaController({');
    expect(bubbles).not.toMatch(/renderComponent|wrapSomeSolid|SolidJSHotReloadGuardProvider|solid-js/);
    expect(owners).not.toMatch(/solid-js|@helpers\/solid|@lib\/solidjs|renderComponent|__awaiter|\.jsx['"]/);
  });
});
