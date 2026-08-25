import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const root = resolve('src/components/popups');
const read = (name) => readFileSync(resolve(root, name), 'utf8');

describe('payment popup controller boundary', () => {
  it('keeps payment form selection and lifecycle behind a neutral controller', () => {
    const controller = read('payment.js');
    expect(controller).toContain('getPaymentForm');
    expect(controller).toContain('PopupStarsPay');
    expect(controller).toContain('setPaymentForm');
    expect(controller).not.toContain('createPopup');
    expect(controller).not.toContain('solid-js');
    expect(controller).not.toContain('PopupElement');
  });
});
