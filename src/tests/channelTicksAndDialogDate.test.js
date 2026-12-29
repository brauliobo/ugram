import {beforeAll, describe, expect, it} from 'vitest';
import I18n from '@lib/langPack';
import isMessageOutAlwaysRead from '@appManagers/utils/messages/isMessageOutAlwaysRead';
import {formatDateAccordingToTodayNew} from '@helpers/date';

beforeAll(() => {
  I18n.applyLangPack({lang_code: 'en', strings: [], version: 0});
  I18n.setTimeFormat('24h');
});

describe('tdesktop channel/bot double-tick parity & chatlist 20h timestamp', () => {
  const myId = 91118049;

  it('marks outgoing broadcast channel posts as always read (double tick) while keeping megagroup unread tracking', () => {
    const channel = {_: 'channel', id: 1001, pFlags: {broadcast: true}};
    const megagroup = {_: 'channel', id: 1002, pFlags: {megagroup: true}};
    const channelMsg = {_: 'message', mid: 50, peerId: -1001, pFlags: {out: true, unread: true}};
    const groupMsg = {_: 'message', mid: 50, peerId: -1002, pFlags: {out: true, unread: true}};

    expect(isMessageOutAlwaysRead(channel, channelMsg, myId)).toBe(true);
    expect(isMessageOutAlwaysRead(megagroup, groupMsg, myId)).toBe(false);
  });

  it('marks outgoing non-support bot, Saved Messages, and migrated chats as always read, but respects scheduled/sending/error', () => {
    const bot = {_: 'user', id: 555, pFlags: {bot: true}};
    const supportBot = {_: 'user', id: 777, pFlags: {bot: true, support: true}};
    const human = {_: 'user', id: 888, pFlags: {}};
    const migratedChat = {_: 'chat', id: 333, migrated_to: {_: 'inputChannel', channel_id: 999}, pFlags: {}};

    expect(isMessageOutAlwaysRead(bot, {peerId: 555, pFlags: {out: true}}, myId)).toBe(true);
    expect(isMessageOutAlwaysRead(supportBot, {peerId: 777, pFlags: {out: true}}, myId)).toBe(false);
    expect(isMessageOutAlwaysRead(human, {peerId: 888, pFlags: {out: true}}, myId)).toBe(false);
    expect(isMessageOutAlwaysRead(migratedChat, {peerId: -333, pFlags: {out: true}}, myId)).toBe(true);
    expect(isMessageOutAlwaysRead(human, {peerId: myId, pFlags: {out: true}}, myId)).toBe(true);

    // Scheduled / sending / error never show double-check read
    expect(isMessageOutAlwaysRead(bot, {peerId: 555, pFlags: {out: true, is_scheduled: true}}, myId)).toBe(false);
    expect(isMessageOutAlwaysRead(bot, {peerId: 555, pFlags: {out: true, is_outgoing: true}}, myId)).toBe(false);
    expect(isMessageOutAlwaysRead(bot, {peerId: 555, error: true, pFlags: {out: true}}, myId)).toBe(false);
  });

  it('formats chatlist timestamps within 20 hours across midnight as HH:MM like tdesktop FormatDialogsDate', () => {
    const now = new Date(2026, 11, 29, 13, 4, 0); // Tue Dec 29 13:04
    const fifteenHoursAgo = new Date(2026, 11, 28, 22, 1, 0); // Mon Dec 28 22:01 (15h ago < 20h)
    const twentyFiveHoursAgo = new Date(2026, 11, 28, 12, 0, 0); // Mon Dec 28 12:00 (25h ago >= 20h, < 7d)
    const tenDaysAgo = new Date(2026, 11, 19, 12, 0, 0); // Dec 19 (>= 7d, same year)

    const recentEl = formatDateAccordingToTodayNew(fifteenHoursAgo, now);
    expect(recentEl.textContent).toMatch(/22:01|10:01/);

    const weekdayEl = formatDateAccordingToTodayNew(twentyFiveHoursAgo, now);
    expect(weekdayEl.textContent).not.toMatch(/\d{1,2}:\d{2}/);
    expect(weekdayEl.textContent.trim().length).toBeGreaterThan(0);

    const olderEl = formatDateAccordingToTodayNew(tenDaysAgo, now);
    expect(olderEl.textContent).toMatch(/19/);
  });
});
