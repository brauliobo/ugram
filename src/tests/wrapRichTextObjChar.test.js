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
});
