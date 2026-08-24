/*
 * Message protocol between the main thread and the e2e encrypt worker.
 *
 * The worker owns the E2eCall instance (and therefore the long-lived
 * Ed25519 private key + derived shared keys), so the main thread NEVER sees
 * raw key material. Requests are RPC-style with a numeric `id`; the worker
 * replies with `{kind: 'ok' | 'err', id, ...}`. Asynchronous state updates
 * use `{kind: 'event', event}` and are not tied to a request id.
 *
 * All Uint8Arrays and bigints traverse the postMessage boundary via
 * structured clone (no manual transferables) — keeps both sides simple at
 * the cost of one copy per message. If profiling shows this matters for the
 * per-frame crypto path, we can swap to transferables later.
 */
export {};
