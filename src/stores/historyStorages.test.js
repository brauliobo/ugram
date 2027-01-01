import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test, vi} from 'vitest';
import {_useHistoryStorage, createHistoryStoragesStore} from './historyStorages';

const createStorage = (key) => ({count: null, history: {items: []}, key});

describe('history storages', () => {
  test('keeps stable per-key history, tuple and accessor identities', () => {
    const store = createHistoryStoragesStore({createHistoryStorage: createStorage});
    const tuple = store.use('peer_1');
    expect(store.use('peer_1')).toBe(tuple);
    expect(store.get('peer_1')).toBe(tuple[0]);
    expect(store.getAccessor('peer_1')).toBe(tuple[1].accessor);
    expect(store.getAccessor('peer_1')()).toBe(tuple[0]);
    expect(store.get()).toBeUndefined();
  });

  test('publishes ordered property, updater and merge changes without replacing history', () => {
    const store = createHistoryStoragesStore({createHistoryStorage: createStorage});
    const [historyStorage, setHistoryStorage] = store.use('peer_1');
    const listener = vi.fn((value, change) => ({change, count: value.count}));
    const values = [];
    setHistoryStorage.accessor.subscribe((value, change) => {
      listener(value, change);
      values.push(value.count);
    });

    setHistoryStorage('count', 1);
    setHistoryStorage('count', (count) => count + 1);
    setHistoryStorage({count: 3, readMaxId: 9});
    setHistoryStorage('readMaxId', undefined);

    expect(store.get('peer_1')).toBe(historyStorage);
    expect(historyStorage).toEqual({count: 3, history: {items: []}, key: 'peer_1'});
    expect(values).toEqual([1, 2, 3, 3]);
    expect(listener.mock.calls.map(([, change]) => change.path)).toEqual([
      ['count'],
      ['count'],
      [],
      ['readMaxId']
    ]);
  });

  test('moves keys without changing identity and preserves iteration order', () => {
    const store = createHistoryStoragesStore({createHistoryStorage: createStorage});
    const first = store.use('peer_1');
    const second = store.use('peer_2');
    store.changeKey('peer_1', 'peer_3');
    const recreated = store.use('peer_1');

    expect(store.use('peer_3')).toBe(first);
    expect(recreated).not.toBe(first);
    const entries = [];
    store.iterate((key, tuple) => entries.push([key, tuple]));
    expect(entries).toEqual([['peer_2', second], ['peer_3', first], ['peer_1', recreated]]);
  });

  test('keeps deleted stale updates isolated from a recreated key', () => {
    const store = createHistoryStoragesStore({createHistoryStorage: createStorage});
    const [staleHistory, staleSetter] = store.use('peer_1');
    store.delete('peer_1');
    const [currentHistory] = store.use('peer_1');

    staleSetter('count', 99);
    expect(staleHistory.count).toBe(99);
    expect(currentHistory.count).toBeNull();
    expect(store.get('peer_1')).toBe(currentHistory);
  });

  test('keeps framework ownership outside the neutral source and chat-open path', () => {
    const source = fs.readFileSync(path.resolve('src/stores/historyStorages.js'), 'utf8');
    const chat = fs.readFileSync(path.resolve('src/components/chat/chat.js'), 'utf8');
    const topbar = fs.readFileSync(path.resolve('src/components/chat/topbar.js'), 'utf8');

    expect(source).toContain(`from '@helpers/observableSnapshot'`);
    expect(source).not.toMatch(/solid-js|@helpers\/solid/);
    expect(source).not.toMatch(/rootScope|appMessagesManager|invokeApi|await /);
    expect(chat).toContain(`from '@stores/historyStorages'`);
    expect(chat).not.toContain(`from '@helpers/solid/useHistoryStorage'`);
    expect(topbar).toContain(`from '@stores/historyStorages'`);
    expect(topbar).not.toContain(`from '@helpers/solid/useHistoryStorage'`);
  });
});
