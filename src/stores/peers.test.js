import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test, vi} from 'vitest';
import {createPeersStore} from './peers';

const userId = 41;
const chatId = 73;
const userPeerId = 41;
const chatPeerId = -73;
const userLookupId = {toPeerId: () => userPeerId};
const chatLookupId = {toPeerId: () => chatPeerId};

const user = (firstName, extra = {}) => ({
  _: 'user',
  first_name: firstName,
  id: userId,
  pFlags: {contact: true},
  usernames: [{active: true, username: firstName.toLowerCase()}],
  ...extra
});

describe('peers store', () => {
  test('keeps cache and peer identity while reconciling nested updates', () => {
    const store = createPeersStore();
    store.reconcilePeer(userPeerId, user('First'));
    const peers = store.getPeers();
    const identity = store.getPeer(userPeerId);
    const flags = identity.pFlags;
    const usernames = identity.usernames;

    store.reconcilePeer(userPeerId, user('Updated', {last_name: 'Name', pFlags: {bot: true}}));

    expect(store.getPeers()).toBe(peers);
    expect(store.getPeer(userPeerId)).toBe(identity);
    expect(identity.pFlags).toBe(flags);
    expect(identity.usernames).toBe(usernames);
    expect(identity).toMatchObject({first_name: 'Updated', last_name: 'Name', pFlags: {bot: true}});
    expect(identity.pFlags.contact).toBeUndefined();
  });

  test('publishes mutations synchronously in update order and deduplicates equal data', () => {
    const store = createPeersStore();
    const updates = [];
    const peerValues = [];
    store.source.subscribe(({change, revision}) => {
      updates.push({change, revision, title: store.getPeer(chatPeerId)?.title});
    });
    store.getPeerAccessor(chatPeerId).subscribe((peer) => peerValues.push(peer?.title));

    expect(store.reconcilePeer(chatPeerId, {_: 'chat', id: chatId, title: 'First'})).toBe(true);
    expect(store.reconcilePeer(chatPeerId, {_: 'chat', id: chatId, title: 'First'})).toBe(false);
    expect(store.reconcilePeer(chatPeerId, {_: 'chat', id: chatId, title: 'Latest'})).toBe(true);

    expect(updates).toEqual([
      {change: {peerId: chatPeerId}, revision: 1, title: 'First'},
      {change: {peerId: chatPeerId}, revision: 2, title: 'Latest'}
    ]);
    expect(peerValues).toEqual(['First', 'Latest']);
  });

  test('merges bulk cache updates without deleting omitted peers', () => {
    const store = createPeersStore();
    store.reconcilePeers({
      [chatPeerId]: {_: 'chat', id: chatId, title: 'Chat'},
      [userPeerId]: user('First')
    });
    const userIdentity = store.getUser(userLookupId);
    const listener = vi.fn();
    store.source.subscribe(listener);

    store.reconcilePeers({[userPeerId]: user('Updated')});

    expect(store.getChat(chatLookupId).title).toBe('Chat');
    expect(store.getUser(userLookupId)).toBe(userIdentity);
    expect(store.getUser(userLookupId).first_name).toBe('Updated');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].change.peerIds).toEqual([String(userPeerId)]);
  });

  test('deletes peers once and keeps dynamic lookup accessors request-free', () => {
    const store = createPeersStore();
    let selectedPeerId = userPeerId;
    const accessor = store.getPeerAccessor(() => selectedPeerId);
    store.reconcilePeers({
      [chatPeerId]: {_: 'chat', id: chatId, title: 'Chat'},
      [userPeerId]: user('First')
    });

    expect(accessor()).toBe(store.getUser(userLookupId));
    selectedPeerId = chatPeerId;
    expect(accessor()).toBe(store.getChat(chatLookupId));
    expect(store.reconcilePeer(chatPeerId, undefined)).toBe(true);
    expect(accessor()).toBeUndefined();
    expect(store.reconcilePeer(chatPeerId, undefined)).toBe(false);
  });

  test('keeps dynamic legacy Solid accessors reactive through the single bridge', async() => {
    const {createRoot, createSignal} = await import('solid-js');
    const {usePeer} = await import('@helpers/solid/peers');
    const {reconcilePeer} = await import('./peers');
    const firstPeerId = 9_001;
    const secondPeerId = 9_002;
    reconcilePeer(firstPeerId, {_: 'user', first_name: 'First', id: firstPeerId});
    reconcilePeer(secondPeerId, {_: 'user', first_name: 'Second', id: secondPeerId});

    createRoot((dispose) => {
      const [selectedPeerId, setSelectedPeerId] = createSignal(firstPeerId);
      const peer = usePeer(selectedPeerId);
      expect(peer().first_name).toBe('First');
      reconcilePeer(firstPeerId, {_: 'user', first_name: 'Updated', id: firstPeerId});
      expect(peer().first_name).toBe('Updated');
      setSelectedPeerId(secondPeerId);
      expect(peer().first_name).toBe('Second');
      dispose();
    });

    reconcilePeer(firstPeerId, undefined);
    reconcilePeer(secondPeerId, undefined);
  });

  test('keeps the source framework neutral and legacy reactivity behind one bridge', () => {
    const source = fs.readFileSync(path.resolve('src/stores/peers.js'), 'utf8');
    const bridge = fs.readFileSync(path.resolve('src/helpers/solid/peers.js'), 'utf8');
    const directConsumers = fs.readFileSync(path.resolve('src/lib/apiManagerProxy.js'), 'utf8') +
      fs.readFileSync(path.resolve('src/stores/communities.js'), 'utf8');
    const legacyConsumers = [
      'src/components/chat/chat.js',
      'src/components/profile/peerProfileController.js',
      'src/hooks/useProfileColors.js',
      'src/lib/appImManager.js'
    ].map((file) => fs.readFileSync(path.resolve(file), 'utf8'));

    expect(source).toContain('from \'@helpers/observableSnapshot\'');
    expect(source).not.toMatch(/solid-js|@helpers\/solid|rootScope|appPeersManager|Promise|async|await/);
    expect(bridge).toContain('from \'@stores/peers\'');
    expect(bridge).toContain('from \'solid-js/store\'');
    expect(directConsumers).not.toContain('from \'@helpers/solid/peers\'');
    expect(legacyConsumers[0]).toContain('from \'@helpers/solid/peers\'');
    expect(legacyConsumers[0]).not.toContain('from \'@stores/peers\'');
    expect(legacyConsumers[1]).not.toContain('from \'@helpers/solid/peers\'');
    expect(legacyConsumers[1]).toContain('from \'@stores/peers\'');
  });
});
