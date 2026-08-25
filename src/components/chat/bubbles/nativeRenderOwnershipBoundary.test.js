import fs from 'node:fs';
import path from 'node:path';
import {collectSourceGraph} from '@/tests/helpers/sourceGraph';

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

  it('keeps the production-reachable bubble-parts graph native and modern', () => {
    const sourceRoot = path.resolve('src');
    const entry = path.resolve('src/components/chat/bubbles.js');
    const groupsEntry = path.resolve('src/components/chat/bubbleGroups.js');
    const boundary = path.resolve('src/components/chat/bubbleParts');
    const graph = collectSourceGraph(sourceRoot, entry, boundary);
    collectSourceGraph(sourceRoot, groupsEntry, boundary).forEach((source, file) => graph.set(file, source));
    const productionSources = [...graph.entries()].filter(([file]) => file.startsWith(boundary));
    const violations = productionSources.filter(([, source]) => /from ['"]solid-js|solid-js\/web|@helpers\/solid|@lib\/solidjs|renderComponent|createApp\(|__awaiter|\bfunction\*|\byield\b/.test(source));

    expect(productionSources.length).toBeGreaterThan(20);
    expect(violations.map(([file]) => path.relative(sourceRoot, file))).toEqual([]);
    expect(productionSources.some(([file]) => file.endsWith('.jsx'))).toBe(false);
    [
      'botforumNewTopic.js',
      'chatThreadSeparator.js',
      'continueLastTopicReplyMarkup/content.js',
      'replyMarkupLayout.js',
      'suggestedPostActionContent.js',
      'suggestedPostReplyMarkupContent.js'
    ].forEach((relativePath) => expect(graph.has(path.resolve(boundary, relativePath))).toBe(true));
  });
});
