import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, test, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {
  createAdminRecentActionsNavigation,
  createAdminRecentActionsPresentation
} from '@components/vueTabs/adminRecentActionsPresentation';
import {createFullPeersStore} from '@stores/fullPeers';
import {createPeersStore} from '@stores/peers';

function createFullPeers(getProfile = vi.fn().mockResolvedValue({_: 'userFull'})) {
  return createFullPeersStore({
    clearInterval: vi.fn(),
    clearTimeout: vi.fn(),
    getProfile,
    now: () => 0,
    setInterval: vi.fn(() => 1),
    setTimeout: vi.fn(() => 2),
    subscribe: () => () => {},
    ttl: 60_000
  });
}

describe('admin recent actions Vue presentation', () => {
  test('reacts to neutral peer and full-peer identity while formatting native values', async() => {
    const peers = createPeersStore();
    const getProfile = vi.fn().mockResolvedValue({_: 'userFull', private_forward_name: 'Private Admin'});
    const presentation = createAdminRecentActionsPresentation({
      formatTimestamp: (timestamp) => `date:${timestamp}`,
      fullPeers: createFullPeers(getProfile),
      peers
    });
    const listener = vi.fn();
    const unsubscribe = presentation.subscribePeer(10, listener);

    await vi.waitFor(() => expect(presentation.getPeer(10).title).toBe('Private Admin'));
    peers.reconcilePeer(10, {_: 'user', first_name: 'Preview', id: 10, last_name: 'Admin'});
    expect(listener).toHaveBeenCalled();
    expect(presentation.getPeer(10).title).toBe('Preview Admin');
    expect(presentation.formatTimestamp(1)).toBe('date:1');

    unsubscribe();
    presentation.dispose();
  });

  test('resolves portable entry descriptors through the neutral peer cache', () => {
    const peers = createPeersStore();
    peers.reconcilePeer(100..toPeerId(true), {_: 'channel', id: 100, pFlags: {}, title: 'Group'});
    const presentation = createAdminRecentActionsPresentation({fullPeers: createFullPeers(), peers});
    const entry = presentation.resolveEntry({
      channelId: 100,
      event: {
        _: 'channelAdminLogEvent',
        action: {_: 'channelAdminLogEventActionToggleInvites', new_value: true},
        date: 1,
        id: 1,
        user_id: 10
      }
    });

    expect(entry).toMatchObject({icon: 'link', model: {actor: {peerId: 10}}});
    presentation.dispose();
  });

  test('routes permissions, message and chat intents only through injected callbacks', async() => {
    const openLogMessage = vi.fn();
    const openParticipantPermissions = vi.fn();
    const viewChat = vi.fn();
    const navigation = createAdminRecentActionsNavigation({openLogMessage, openParticipantPermissions, viewChat});

    navigation.openActor(100, 10);
    navigation.handleIntent({type: 'open-participant-permissions', channelId: 100, peerId: 11}, 100);
    navigation.handleIntent({type: 'open-log-message', channelId: 100, message: {id: 1}}, 100);
    navigation.viewChat({channelId: 100});

    expect(openParticipantPermissions).toHaveBeenNthCalledWith(1, 100, 10);
    expect(openParticipantPermissions).toHaveBeenNthCalledWith(2, 100, 11);
    expect(openLogMessage).toHaveBeenCalledWith(expect.objectContaining({type: 'open-log-message'}));
    expect(viewChat).toHaveBeenCalledWith({channelId: 100});
  });

  test('keeps the production surface free of the removed bridge and direct Solid ownership', () => {
    const tab = readFileSync(resolve('src/components/vueTabs/AdminRecentActionsTab.vue'), 'utf8');
    const entry = readFileSync(resolve('src/components/vueTabs/AdminRecentActionsLogEntry.vue'), 'utf8');
    const registry = readFileSync(resolve('src/components/solidJsTabs/tabs.js'), 'utf8');

    expect(tab).toContain('template lang="pug"');
    expect(tab).toContain('Teleport(:to="props.tab.header")');
    expect(`${tab}\n${entry}`).not.toMatch(/solid-js|adminRecentActionsBridge|renderPeerTitle|ButtonIcon/);
    expect(registry).not.toContain('adminRecentActionsBridge');
  });
});
