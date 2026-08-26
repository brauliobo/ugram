import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {extractReferences} from '../../scripts/extract-reference-api.mjs';

describe('reference API extractor', () => {
  let root;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ugram-reference-api-'));
  });

  afterEach(() => {
    rmSync(root, {recursive: true, force: true});
  });

  it('extracts Swift and Desktop call syntax while ignoring comments and strings', () => {
    const swiftRoot = join(root, 'swift');
    const desktopRoot = join(root, 'desktop');
    mkdirSync(swiftRoot);
    mkdirSync(desktopRoot);
    mkdirSync(join(desktopRoot, 'Telegram', 'SourceFiles', 'mtproto', 'scheme'), {recursive: true});
    const swift = join(swiftRoot, 'Example.swift');
    const desktop = join(desktopRoot, 'example.cpp');
    writeFileSync(swift, [
      '// Api.functions.channels.editAdmin(channel: channel)',
      'let request = Api.functions.channels.getForumTopics(channel: channel)',
      'let duplicate = Api.functions.channels.getForumTopics(channel: channel)',
      '/* Api.functions.messages.getHistory(peer: peer) */',
      'let text = "Api.functions.messages.search(peer: peer)"'
    ].join('\n'));
    writeFileSync(desktop, [
      '// MTPchannels_EditAdmin(channel)',
      'auto request = MTPchannels_GetParticipants(channel);',
      'auto duplicate = MTPchannels_GetParticipants(channel);',
      'auto result = MTPauth_Authorization();',
      'auto ping = MTPping();',
      '/* MTPmessages_GetHistory(peer) */',
      'const char *text = "MTPmessages_Search(peer)";'
    ].join('\n'));
    writeFileSync(join(desktopRoot, 'Telegram', 'SourceFiles', 'mtproto', 'scheme', 'api.tl'), [
      '---functions---',
      'ping#123 = Pong;',
      'channels.getParticipants#456 channel:InputChannel = channels.ChannelParticipants;'
    ].join('\n'));

    const result = extractReferences([
      {name: 'telegramswift', path: swiftRoot},
      {name: 'tdesktop', path: desktopRoot}
    ]);

    expect(result.clients.telegramswift.called_methods).toEqual(['channels.getForumTopics']);
    expect(result.clients.telegramswift.call_sites).toHaveLength(2);
    expect(result.clients.tdesktop.called_methods).toEqual(['channels.getParticipants', 'ping']);
    expect(result.clients.tdesktop.call_sites).toHaveLength(3);
    expect(result.clients.telegramswift.call_sites[0]).toMatchObject({
      method: 'channels.getForumTopics',
      path: 'Example.swift',
      line: 2,
      source: 'telegramswift'
    });
    expect(result.clients.tdesktop.call_sites[0]).toMatchObject({
      method: 'channels.getParticipants',
      path: 'example.cpp',
      line: 2,
      source: 'tdesktop'
    });
  });
});
