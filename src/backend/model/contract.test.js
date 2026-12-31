import {describe, expect, it} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {MODEL_CONTRACT, validateModel} from './contract.js';
import telegramModel from '@/backends/telegram/model/index.js';

describe('backend model contract', () => {
  it('validates the Telegram model implementation', () => {
    expect(validateModel(telegramModel)).toBe(telegramModel);
  });

  it('fails loudly on non-object or missing domains', () => {
    expect(() => validateModel(null)).toThrow(/non-null object/);
    expect(() => validateModel({})).toThrow(/peer \(missing domain for feature "core"\)/);
  });

  it('fails loudly on missing or non-function entries', () => {
    const broken = {...telegramModel, peer: {...telegramModel.peer, kind: undefined, isBot: true}};
    expect(() => validateModel(broken)).toThrow(/peer\.kind/);
    expect(() => validateModel(broken)).toThrow(/peer\.isBot/);
  });

  it('exposes every contract domain as frozen with only functions', () => {
    for(const [domain, fns] of Object.entries(MODEL_CONTRACT)) {
      expect(Object.isFrozen(telegramModel[domain])).toBe(true);
      for(const fn of fns) {
        expect(typeof telegramModel[domain][fn]).toBe('function');
      }
    }
  });

  it('contains no Telegram TL names or pFlags in src/backend/model/', () => {
    const dir = path.resolve(process.cwd(), 'src/backend/model');
    const forbidden = /\b(pFlags|messageMedia|messageAction|messageEntity|pageBlock|inputInvoice|inputMessagesFilter|inputPrivacy|peerChannel|peerUser|chatParticipant|channelParticipant|wallPaperNoFile)\b/;
    for(const name of ['kinds.js', 'input.js', 'contract.js', 'coreContract.js', 'featureContracts.js', 'index.js']) {
      const src = fs.readFileSync(path.join(dir, name), 'utf8');
      expect(src, `${name} must stay provider-neutral`).not.toMatch(forbidden);
    }
  });
});
