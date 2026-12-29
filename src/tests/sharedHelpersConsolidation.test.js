import {describe, expect, test} from 'vitest';
import {getPeerDisplayName, getUserFullName} from '@helpers/peerDisplayName';
import {getMediaPreviewLabel, truncatePreviewText} from '@helpers/mediaPreviewLabel';

describe('shared helpers consolidation', () => {
  describe('getUserFullName', () => {
    test('joins first and last name and trims extra whitespace', () => {
      expect(getUserFullName({first_name: 'Ada', last_name: 'Lovelace'})).toBe('Ada Lovelace');
      expect(getUserFullName({first_name: '  Ada ', last_name: ''})).toBe('Ada');
      expect(getUserFullName({first_name: '', last_name: ' Lovelace '})).toBe('Lovelace');
    });

    test('returns empty string for missing or empty user objects', () => {
      expect(getUserFullName(null)).toBe('');
      expect(getUserFullName(undefined)).toBe('');
      expect(getUserFullName({})).toBe('');
      expect(getUserFullName({first_name: '   ', last_name: '  '})).toBe('');
    });
  });

  describe('getPeerDisplayName', () => {
    test('returns fallback when peer is missing', () => {
      expect(getPeerDisplayName(null)).toBe('');
      expect(getPeerDisplayName(undefined, {fallback: '42'})).toBe('42');
      expect(getPeerDisplayName(null, {fallback: undefined})).toBe('');
    });

    test('formats user peers with full name, username, and fallback precedence', () => {
      expect(getPeerDisplayName({_: 'user', first_name: 'Grace', last_name: 'Hopper', username: 'ghopper'})).toBe('Grace Hopper');
      expect(getPeerDisplayName({_: 'user', username: 'ghopper'}, {fallback: '123'})).toBe('ghopper');
      expect(getPeerDisplayName({_: 'user', username: 'ghopper'}, {fallback: '123', includeUsername: false})).toBe('123');
      expect(getPeerDisplayName({_: 'user'}, {fallback: '123'})).toBe('123');
    });

    test('formats untyped user-like peers without title', () => {
      expect(getPeerDisplayName({first_name: 'Alan', last_name: 'Turing'})).toBe('Alan Turing');
      expect(getPeerDisplayName({username: 'aturing'}, {fallback: 'You'})).toBe('aturing');
      expect(getPeerDisplayName({username: 'aturing'}, {fallback: 'You', includeUsername: false})).toBe('You');
    });

    test('formats chat and channel peers using trimmed title before other fields', () => {
      expect(getPeerDisplayName({_: 'channel', title: '  News Channel  ', username: 'news'})).toBe('News Channel');
      expect(getPeerDisplayName({_: 'chat', title: '', username: 'team'}, {fallback: '-100'})).toBe('team');
      expect(getPeerDisplayName({_: 'chat', title: '', username: 'team'}, {fallback: '-100', includeUsername: false})).toBe('-100');
      expect(getPeerDisplayName({_: 'userEmpty'}, {fallback: '99'})).toBe('99');
    });
  });

  describe('truncatePreviewText', () => {
    test('normalizes whitespace and keeps strings within maxLen', () => {
      expect(truncatePreviewText('  hello   world \n test  ')).toBe('hello world test');
      expect(truncatePreviewText('exact', 5)).toBe('exact');
    });

    test('truncates long strings with trailing ellipsis', () => {
      const long = 'a'.repeat(70);
      expect(truncatePreviewText(long)).toBe(`${'a'.repeat(59)}…`);
      expect(truncatePreviewText('hello world', 8)).toBe('hello w…');
      expect(truncatePreviewText('hello   world', 7)).toBe('hello…');
    });

    test('handles non-string and blank inputs', () => {
      expect(truncatePreviewText(null)).toBe('');
      expect(truncatePreviewText(undefined)).toBe('');
      expect(truncatePreviewText(123)).toBe('');
      expect(truncatePreviewText('   \t\n  ')).toBe('');
    });
  });

  describe('getMediaPreviewLabel', () => {
    test('handles empty and non-object media with configurable emptyLabel', () => {
      expect(getMediaPreviewLabel(null)).toBe('');
      expect(getMediaPreviewLabel(undefined, {emptyLabel: 'Empty message'})).toBe('Empty message');
      expect(getMediaPreviewLabel({_: 'messageMediaEmpty'})).toBe('');
      expect(getMediaPreviewLabel({_: 'messageMediaEmpty'}, {emptyLabel: 'Empty message'})).toBe('Empty message');
    });

    test('classifies photo, document subtypes, and filenames', () => {
      expect(getMediaPreviewLabel({_: 'messageMediaPhoto'})).toBe('Photo');
      expect(getMediaPreviewLabel({
        _: 'messageMediaDocument',
        document: {attributes: [{_: 'documentAttributeSticker'}]}
      })).toBe('Sticker');
      expect(getMediaPreviewLabel({
        _: 'messageMediaDocument',
        document: {attributes: [{_: 'documentAttributeAnimated'}]}
      })).toBe('GIF');
      expect(getMediaPreviewLabel({
        _: 'messageMediaDocument',
        document: {attributes: [{_: 'documentAttributeVideo'}]}
      })).toBe('Video');
      expect(getMediaPreviewLabel({
        _: 'messageMediaDocument',
        document: {attributes: [{_: 'documentAttributeVideo', pFlags: {round_message: true}}]}
      })).toBe('Video message');
      expect(getMediaPreviewLabel({
        _: 'messageMediaDocument',
        document: {attributes: [{_: 'documentAttributeAudio'}]}
      })).toBe('Audio');
      expect(getMediaPreviewLabel({
        _: 'messageMediaDocument',
        document: {attributes: [{_: 'documentAttributeAudio', pFlags: {voice: true}}]}
      })).toBe('Voice message');
      expect(getMediaPreviewLabel({
        _: 'messageMediaDocument',
        document: {attributes: [{_: 'documentAttributeFilename', file_name: 'quarterly-report.pdf'}]}
      })).toBe('quarterly-report.pdf');
      expect(getMediaPreviewLabel({
        _: 'messageMediaDocument',
        document: {attributes: [{_: 'documentAttributeFilename', file_name: 'quarterly-report.pdf'}]}
      }, {documentFallbackLabel: 'Document', includeFileName: false})).toBe('Document');
      expect(getMediaPreviewLabel({
        _: 'messageMediaDocument',
        document: {attributes: []}
      })).toBe('File');
    });

    test('classifies poll, contact, location, dice, story, giveaway, webpage, and fallback media', () => {
      expect(getMediaPreviewLabel({_: 'messageMediaPoll', poll: {question: 'Favorite editor?'}})).toBe('Favorite editor?');
      expect(getMediaPreviewLabel({_: 'messageMediaPoll', poll: {question: {text: 'Structured question'}}})).toBe('Structured question');
      expect(getMediaPreviewLabel({_: 'messageMediaPoll', poll: {question: 'Hidden'}}, {includePollQuestion: false})).toBe('Poll');
      expect(getMediaPreviewLabel({_: 'messageMediaPoll'})).toBe('Poll');
      expect(getMediaPreviewLabel({_: 'messageMediaContact'})).toBe('Contact');
      expect(getMediaPreviewLabel({_: 'messageMediaGeo'})).toBe('Location');
      expect(getMediaPreviewLabel({_: 'messageMediaGeoLive'})).toBe('Location');
      expect(getMediaPreviewLabel({_: 'messageMediaVenue'})).toBe('Location');
      expect(getMediaPreviewLabel({_: 'messageMediaDice', emoticon: '🎲'})).toBe('🎲');
      expect(getMediaPreviewLabel({_: 'messageMediaDice'})).toBe('Dice');
      expect(getMediaPreviewLabel({_: 'messageMediaStory'})).toBe('Story');
      expect(getMediaPreviewLabel({_: 'messageMediaGiveaway'})).toBe('Giveaway');
      expect(getMediaPreviewLabel({_: 'messageMediaGiveawayResults'})).toBe('Giveaway');
      expect(getMediaPreviewLabel({_: 'messageMediaWebPage'})).toBe('');
      expect(getMediaPreviewLabel({_: 'messageMediaWebPage'}, {webPageLabel: 'Link'})).toBe('Link');
      expect(getMediaPreviewLabel({_: 'messageMediaInvoice'})).toBe('Media');
      expect(getMediaPreviewLabel({_: 'messageMediaInvoice'}, {fallbackLabel: 'Attachment'})).toBe('Attachment');
    });
  });
});
