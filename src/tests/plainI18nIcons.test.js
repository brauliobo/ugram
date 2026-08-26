import {afterEach, describe, expect, it} from 'vitest';
import Icons from '@/icons';
import I18n from '@lib/langPack';

const key = '__testPlainI18nIcons';

afterEach(() => I18n.strings.delete(key));

describe('plain i18n icon formatting', () => {
    it('converts navigation markers to readable arrows', () => {
        I18n.strings.set(key, {_: 'langPackString', key, value: 'Go > Back <'});

        expect(I18n.format(key, true)).toBe('Go›Back‹');
    });

    it('converts icons inside links without changing rich output', () => {
        I18n.strings.set(key, {_: 'langPackString', key, value: '[Learn More >]()'});

        expect(I18n.format(key, true, [document.createElement('a')])).toBe('Learn More›');

        const anchor = document.createElement('a');
        const rich = I18n.format(key, false, [anchor]);
        expect(rich).toEqual([anchor]);
        expect(anchor.textContent).toBe(`Learn More${String.fromCharCode(parseInt(Icons.next, 16))}`);
        expect(anchor.querySelector('.tgico')).not.toBeNull();
    });
});
