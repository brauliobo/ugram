# Ugram Local Persistent Cache DB

A tdesktop-style, durable, bounded local persistent cache layer enabling **frame-1 cold-start hydration** of dialogs, peers, and recent messages before MTProto finishes connecting, architected behind a pluggable storage driver interface (`idb`, `sqlite`, `pglite`).

## Architecture

```
Boot (main thread)
  └─ loadState.js (non-blocking)
       └─ hydrateColdStart({accountNumber, peersStore, dialogsStore})
            └─ LocalCacheDb (pluggable driver: idb | sqlite | pglite)
                 ├─ peers   ─▶ peersStore.reconcilePeers(...)   [live-data-wins]
                 └─ dialogs ─▶ dialogsStore.reconcileDialogs(...) [live-data-wins]

Runtime (background, zero main-thread jank)
  └─ DialogsStorage.setDialogToState / clearDialogFromState / clear
       └─ persistDialogSnapshot / persistMessagesSnapshot / deleteDialogSnapshot
            └─ requestIdleCallback (or 80ms debounce) coalesced batch write
                 └─ LocalCacheDb.putMany(...) + periodic LRU prune()
```

## Tables & Schema (`ugram-local-cache-v1-account-<N>`)

| Table | Primary Key | Columns | Indexes |
|---|---|---|---|
| `dialogs` | `peer_id` | `folder_id`, `peer_id`, `index_key`, `updated_at`, `payload` | `by_folder`, `by_index_key`, `by_updated_at` |
| `peers` | `peer_id` | `peer_id`, `updated_at`, `payload` | `by_updated_at` |
| `messages` | `key` (`${peer_id}:${mid}`) | `key`, `peer_id`, `mid`, `date`, `updated_at`, `payload` | `by_peer_id`, `by_peer_date`, `by_updated_at` |
| `meta` | `key` | `key`, `value`, `updated_at` | — |

### Binary Preservation
The default IndexedDB driver relies on the browser's structured clone algorithm rather than JSON serialization. `Uint8Array` fields (such as `stripped_thumb`, `file_reference`, and media bytes) survive round-trips intact as `Uint8Array` instances. If a payload contains non-cloneable properties (e.g. functions or symbols), `sanitizeForStructuredClone()` strips only those properties on `DataCloneError` retry while keeping all binary `TypedArray` / `ArrayBuffer` values intact.

### Bounded LRU Caps
`DEFAULT_LOCAL_CACHE_LIMITS` keeps local disk usage fast and bounded:
- `maxDialogs`: `500` (most recently updated / highest `index_key`)
- `maxPeers`: `1000` (most recently updated)
- `maxMessageChats`: `30` (most recently active chats)
- `maxMessagesPerChat`: `50` (newest messages by `date`, `mid`)

## Pluggable Storage Drivers

Any SQLite (e.g., Electron `better-sqlite3`), PGlite, or custom storage backend can drop in behind the exact same table schema without changing callers:

```js
import {
  registerLocalCacheDriver,
  setDefaultLocalCacheDriver
} from '@/ugram/storage';

registerLocalCacheDriver('sqlite', ({accountNumber, dbName, schema}) => ({
  name: 'sqlite',
  async put(table, record) { /* INSERT OR REPLACE */ },
  async putMany(table, records) { /* transactional batch INSERT OR REPLACE */ },
  async get(table, key) { /* SELECT ... WHERE pk = ? */ },
  async getAll(table) { /* SELECT * FROM table */ },
  async delete(table, key) { /* DELETE FROM table WHERE pk = ? */ },
  async clear(table) { /* DELETE FROM table (or all tables) */ },
  async query(table, {where, orderBy, direction, limit, offset}) { /* ... */ },
  async close() { /* close handle */ }
}));

setDefaultLocalCacheDriver('sqlite');
```

## Safety & Recovery

- **Live data always wins**: `hydrateColdStart` checks `peersStore.getPeer(peerId)` and `dialogsStore.getDialog(peerId)` before reconciling each cached entry, so fresher MTProto updates that arrived during IDB reads are never overwritten.
- **Schema version recovery**: `ensureSchemaVersion()` checks `meta.schema_version`; on mismatch, data tables (`dialogs`, `peers`, `messages`) are cleared cleanly and re-seeded.
- **Auth reset safety**: `loadState.js` clears the account's local cache whenever `writer.resetStorages` flags `dialogs` (e.g. auth key change or forced build reset).
- **Zero startup blocking**: All reads and writes are non-blocking and catch storage errors gracefully so corrupt/unavailable storage never breaks app boot.
