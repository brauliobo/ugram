// @vitest-environment node
import {describe, expect, it} from 'vitest';

describe('worker runtime import without window/document', () => {
  it('loads @backend, backend.model, pure peer colors, and worker-reachable richText modules in pure node', async() => {
    const prevWindow = globalThis.window;
    const prevDocument = globalThis.document;
    // setup.js runs installNodeEnv() which stubs window; strip both so we test true worker globals
    delete globalThis.window;
    delete globalThis.document;

    try {
      expect(typeof window).toBe('undefined');
      expect(typeof document).toBe('undefined');

      const {default: backend} = await import('@backend');
      const {EntityKind, PeerKind, RichBlockKind, RichTextKind} = await import('@backend/model');
      const peerColorMod = await import('@appManagers/utils/peers/getPeerColorById');
      const {default: parseEntities} = await import('@lib/richTextProcessor/parseEntities');
      const {default: parseMarkdown} = await import('@lib/richTextProcessor/parseMarkdown');
      const {default: mergeEntities} = await import('@lib/richTextProcessor/mergeEntities');
      const {default: combineSameEntities} = await import('@lib/richTextProcessor/combineSameEntities');
      const {default: findConflictingEntity} = await import('@lib/richTextProcessor/findConflictingEntity');
      const {sliceTextWithEntities} = await import('@lib/richTextProcessor/sliceTextWithEntities');
      const {concatTextsWithEntities} = await import('@lib/richTextProcessor/concatTextsWithEntities');
      const {default: wrapTextWithEntities} = await import('@lib/richTextProcessor/wrapTextWithEntities');
      const {default: wrapTelegramRichText} = await import('@lib/richTextProcessor/wrapTelegramRichText');
      const {default: inlineMarkdownToRichText} = await import('@lib/richTextProcessor/inlineMarkdownToRichText');
      const {default: parseMarkdownToPage} = await import('@lib/richTextProcessor/parseMarkdownToPage');
      const {flattenRichMessageSummary, richMessageToPage} = await import('@lib/richMessage');

      // Call backend.model in pure node environment (no window/document)
      expect(backend.model.peer.kind({_: 'user', id: 7})).toBe(PeerKind.USER);
      expect(backend.model.peer.avatarColor({_: 'user', id: 7})).toBe('red');
      expect(peerColorMod.getPeerColorsByPeer({_: 'user', id: 7})).toEqual(['#CC5049']);

      // Shared palette mutation visibility: updating DialogColorsFg updates readers immediately
      const origZero = peerColorMod.DialogColorsFg[0];
      try {
        peerColorMod.DialogColorsFg.splice(0, 1, ['#123456', '#654321']);
        expect(peerColorMod.getPeerColorsByPeer({_: 'user', id: 7})).toEqual(['#123456', '#654321']);
        expect(backend.model.peer.colors({_: 'user', id: 7})).toEqual(['#123456', '#654321']);
      } finally {
        peerColorMod.DialogColorsFg.splice(0, 1, origZero);
      }

      // Exercise entity & richDocument model + worker-reachable richText modules
      const parsed = parseEntities('Hello @alice https://example.com');
      expect(parsed.map((e) => backend.model.entity.kind(e))).toEqual([
        EntityKind.MENTION,
        EntityKind.URL
      ]);

      const [mdText, mdEntities] = parseMarkdown('**bold** and `code`');
      expect(mdText).toBe('bold and code');
      expect(mdEntities.map((e) => backend.model.entity.kind(e))).toEqual([
        EntityKind.BOLD,
        EntityKind.CODE
      ]);
      expect(findConflictingEntity(mdEntities, mdEntities[0])).toBe(mdEntities[0]);
      expect(mergeEntities(mdEntities, []).length).toBe(2);
      combineSameEntities(mdEntities);

      const sliced = sliceTextWithEntities(mdText, mdEntities, 0, 4);
      expect(sliced.text).toBe('bold');

      const combined = concatTextsWithEntities([
        backend.model.entity.createTextWithEntities('a', []),
        backend.model.entity.createTextWithEntities('b', [])
      ]);
      expect(combined.text).toBe('ab');

      const wrapped = wrapTextWithEntities(combined);
      expect(wrapped.text).toBe('ab');

      const rt = inlineMarkdownToRichText('**hi**');
      expect(backend.model.richDocument.textKind(rt)).toBe(RichTextKind.BOLD);
      expect(wrapTelegramRichText(rt).text).toBe('hi');

      const page = parseMarkdownToPage('# Title\n\nBody');
      expect(backend.model.richDocument.blockKind(page.blocks[0])).toBe(RichBlockKind.TITLE);

      const rm = {_: 'richMessage', pFlags: {rtl: true}, blocks: page.blocks, photos: [], documents: []};
      expect(backend.model.richDocument.isRtl(richMessageToPage(rm))).toBe(true);
      expect(flattenRichMessageSummary(rm).text).toBe('Title\nBody');
    } finally {
      if(prevWindow !== undefined) globalThis.window = prevWindow;
      if(prevDocument !== undefined) globalThis.document = prevDocument;
    }
  });
});
