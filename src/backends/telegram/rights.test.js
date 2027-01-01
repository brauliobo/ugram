import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {
  fromTelegramBusinessBotRight,
  fromTelegramRight,
  TL_TO_BUSINESS_BOT_RIGHT,
  TL_TO_CHAT_RIGHT,
  toTelegramBusinessBotRight,
  toTelegramRight
} from './rights';

function readSchemaFlagNames(predicate) {
  const schema = JSON.parse(readFileSync(join(process.cwd(), 'src', 'scripts', 'out', 'schema.json'), 'utf8'));
  const ctor = schema.API.constructors.find((c) => c.predicate === predicate);
  expect(ctor, `missing ${predicate} in schema.json`).toBeDefined();
  return ctor.params.filter((p) => p.type.startsWith('flags.') && p.type.endsWith('?true')).map((p) => p.name);
}

describe('Telegram rights vocabulary mapping', () => {
  it('covers every chatAdminRights and chatBannedRights flag in schema.json', () => {
    for(const predicate of ['chatAdminRights', 'chatBannedRights']) {
      for(const flag of readSchemaFlagNames(predicate)) {
        expect(Object.hasOwn(TL_TO_CHAT_RIGHT, flag), `missing ${predicate}.${flag} in TL_TO_CHAT_RIGHT`).toBe(true);
        expect(toTelegramRight(fromTelegramRight(flag))).toBe(flag);
      }
    }
  });

  it('covers every businessBotRights flag in schema.json', () => {
    for(const flag of readSchemaFlagNames('businessBotRights')) {
      expect(Object.hasOwn(TL_TO_BUSINESS_BOT_RIGHT, flag), `missing businessBotRights.${flag}`).toBe(true);
      expect(toTelegramBusinessBotRight(fromTelegramBusinessBotRight(flag))).toBe(flag);
    }
  });

  it('throws on unknown or unmapped right names and TL flags', () => {
    expect(() => toTelegramRight('send_photos')).toThrow(/Unknown chat right/);
    expect(() => toTelegramRight(undefined)).toThrow(/Unknown chat right/);
    expect(() => fromTelegramRight('bogus_flag')).toThrow(/Unknown Telegram chat right flag/);
    expect(() => toTelegramBusinessBotRight('delete_sent_messages')).toThrow(/Unknown business bot right/);
    expect(() => toTelegramBusinessBotRight('sendText')).toThrow(/Unknown business bot right/);
    expect(() => fromTelegramBusinessBotRight('send_plain')).toThrow(/Unknown Telegram business bot right flag/);
  });
});
