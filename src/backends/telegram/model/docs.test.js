import {describe, expect, it} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {MODEL_CONTRACT} from '@backend/model/contract.js';
import telegramModel from './index.js';

describe('docs/backend-model.md parity', () => {
  const docPath = path.resolve(process.cwd(), 'docs/backend-model.md');
  const doc = fs.readFileSync(docPath, 'utf8');
  const matches = [...doc.matchAll(/`backend\.model\.([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)`/g)];

  it('references at least one model function', () => {
    expect(matches.length).toBeGreaterThan(0);
  });

  it('every model function named in docs/backend-model.md exists in MODEL_CONTRACT and telegramModel', () => {
    const missing = [];
    for(const [, domain, fn] of matches) {
      if(!MODEL_CONTRACT[domain]?.includes(fn) || typeof telegramModel[domain]?.[fn] !== 'function') {
        missing.push(`${domain}.${fn}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('every function in MODEL_CONTRACT is documented in docs/backend-model.md', () => {
    const documented = new Set(matches.map(([, domain, fn]) => `${domain}.${fn}`));
    const undocumented = [];
    for(const [domain, fns] of Object.entries(MODEL_CONTRACT)) {
      for(const fn of fns) {
        const key = `${domain}.${fn}`;
        if(!documented.has(key)) undocumented.push(key);
      }
    }
    expect(undocumented).toEqual([]);
  });
});
