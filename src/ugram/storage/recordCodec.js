/**
 * Provider-neutral record codec contract for local cache storage, search
 * indexing, and offline outbox snapshot patching.
 *
 * Generic storage modules (`localCacheDb`, `localCacheHydrator`, `localSearch`,
 * `offlineOutbox`) depend only on this interface and never import any provider
 * implementation directly. Entry points select and pass (or register) a codec
 * explicitly.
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

let registeredCodec = null;

export function validateRecordCodec(codec) {
  if(!codec || typeof codec !== 'object') {
    throw new Error('[LocalCache] Record codec must be an object');
  }
  const missing = RECORD_CODEC_METHODS.filter((name) => typeof codec[name] !== 'function');
  if(missing.length) {
    throw new Error(`[LocalCache] Invalid record codec; missing methods: ${missing.join(', ')}`);
  }
  return codec;
}

export function registerLocalCacheCodec(codec) {
  registeredCodec = validateRecordCodec(codec);
  return registeredCodec;
}

export function hasLocalCacheCodec() {
  return registeredCodec !== null;
}

export function getLocalCacheCodec() {
  if(!registeredCodec) {
    throw new Error('[LocalCache] No record codec registered. Pass a codec explicitly or call registerLocalCacheCodec(codec) at the entry point.');
  }
  return registeredCodec;
}

export function resetLocalCacheCodec() {
  registeredCodec = null;
}
