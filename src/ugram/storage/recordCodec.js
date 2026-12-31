/**
 * Provider-neutral record codec contract for local cache storage, search
 * indexing, and offline outbox snapshot patching.
 *
 * Generic storage modules (`localCacheDb`, `localCacheHydrator`, `localSearch`,
 * `offlineOutbox`) depend only on this interface and never import any provider
 * implementation directly. Every `LocalCacheDb` and `OfflineOutbox` receives
 * its own codec at creation; there is no global default or fallback codec.
 */

export const RECORD_CODEC_METHODS = Object.freeze([
  'extractDialogIndexKey',
  'computeDialogSignature',
  'computePeerSignature',
  'computeMessageSignature',
  'computeFullPeerSignature',
  'computeForumTopicSignature',
  'extractMessageSearchText',
  'classifyMessageMediaKind',
  'getMediaKindsForInputFilter',
  'extractMessageThreadId',
  'matchesMessageFilter',
  'createEmptySearchCounter',
  'patchOutboxMessageSnapshot'
]);

export function validateRecordCodec(codec) {
  if(!codec || typeof codec !== 'object') {
    throw new Error('[LocalCache] Record codec is required and must be an object');
  }
  const missing = RECORD_CODEC_METHODS.filter((name) => typeof codec[name] !== 'function');
  if(missing.length) {
    throw new Error(`[LocalCache] Invalid record codec; missing methods: ${missing.join(', ')}`);
  }
  return codec;
}
