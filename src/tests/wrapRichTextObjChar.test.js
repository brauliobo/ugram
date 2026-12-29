import {describe, expect, it} from 'vitest';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';

describe('wrapRichText U+FFFC sanitization', () => {
  it('strips visible [OBJ] U+FFFC characters from rendered message text while preserving entity offsets', () => {
    const text = 'Intro\n\uFFFC\n\uFFFC\nBoldText';
    const boldOffset = text.indexOf('BoldText');
    const fragment = wrapRichText(text, {
      entities: [{_: 'messageEntityBold', offset: boldOffset, length: 8}]
    });

    const host = document.createElement('div');
    host.append(fragment);
    expect(host.textContent).not.toContain('\uFFFC');
    expect(host.textContent).toBe('Intro\n\n\nBoldText');
    expect(host.querySelector('strong')?.textContent).toBe('BoldText');
  });

  it('preserves U+FFFC inside draft composer mode so input offsets stay intact', () => {
    const fragment = wrapRichText('A\uFFFCB', {wrappingDraft: true, entities: []});
    const host = document.createElement('div');
    host.append(fragment);
    expect(host.textContent).toBe('A\uFFFCB');
  });

  it('keeps blockquotes and pre code blocks inline when noLinebreaks is true (chatlist subtitles & reply previews)', () => {
    const text = 'Uma troca justa:\nUm agente do GRU russo em troca de uma jogadora.';
    const quoteOffset = text.indexOf('Um agente');
    const fragment = wrapRichText(text, {
      noLinebreaks: true,
      noLinks: true,
      entities: [
        {_: 'messageEntityBlockquote', offset: quoteOffset, length: text.length - quoteOffset, pFlags: {}}
      ]
    });
    const host = document.createElement('div');
    host.append(fragment);
    expect(host.querySelector('blockquote')).toBeNull();
    expect(host.querySelector('span.quote-inline')?.textContent).toContain('Um agente do GRU russo');
    expect(host.textContent).toContain('Uma troca justa:');
    expect(host.textContent).toContain('Um agente do GRU russo');

    const codeText = 'Intro\nconst x = 1;';
    const codeOffset = codeText.indexOf('const');
    const codeFragment = wrapRichText(codeText, {
      noLinebreaks: true,
      noLinks: true,
      entities: [
        {_: 'messageEntityPre', offset: codeOffset, length: codeText.length - codeOffset, language: 'js'}
      ]
    });
    const codeHost = document.createElement('div');
    codeHost.append(codeFragment);
    expect(codeHost.querySelector('pre')).toBeNull();
    expect(codeHost.querySelector('code.monospace-text')?.textContent).toBe('const x = 1;');
  });
});
