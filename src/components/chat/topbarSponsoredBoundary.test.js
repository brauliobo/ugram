import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const source = readFileSync('src/components/chat/topbarSponsored.js', 'utf8');

describe('sponsored topbar native boundary', () => {
  it('keeps sponsored plate rendering framework-neutral', () => {
    expect(source).not.toMatch(/solid-js|@helpers\/solid|\.jsx|createEffect|createSignal|Show/);
    expect(source).toContain('createTopbarPlate');
    expect(source).toContain('getSponsoredMessageButtons');
    expect(source).toContain('wrapPhoto');
  });
});
