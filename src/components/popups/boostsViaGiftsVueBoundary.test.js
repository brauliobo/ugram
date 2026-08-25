import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const root = resolve('src/components/popups');
const read = (name) => readFileSync(resolve(root, name), 'utf8');

describe('boost giveaway popup compatibility boundary', () => {
  it('keeps the public lifecycle neutral while preserving the existing giveaway backend', () => {
    const controller = read('boostsViaGifts.js');
    expect(controller).toContain('LegacyPopupBoostsViaGifts');
    expect(controller).toContain('addEventListener');
    expect(controller).not.toContain('PopupElement');
    expect(controller).not.toContain('createPopup');
    expect(controller).not.toContain('solid-js');
  });
});
