const TRANSIENT_ERROR_TYPES = new Set([
  'NETWORK_ERROR',
  'TIMEOUT',
  'CONNECTION_CLOSED',
  'STORAGE_OFFLINE',
  'OFFLINE',
  'AUTH_KEY_UNREGISTERED_TEMPORARY'
]);

const TRANSIENT_ERROR_REGEX = /network|offline|timeout|failed to fetch|socket|disconnect|closed|econnreset|enotfound|etimedout/i;

export function isTransientNetworkError(error) {
  if(!error) {
    return false;
  }
  const type = typeof error.type === 'string' ? error.type : '';
  if(TRANSIENT_ERROR_TYPES.has(type) || type.startsWith('FLOOD_WAIT_')) {
    return true;
  }
  if(error.code === 0 || error.code === 408 || error.code === 429 || error.code === 502 || error.code === 503 || error.code === 504) {
    return true;
  }
  const msg = typeof error === 'string' ? error : (error.message || type);
  return typeof msg === 'string' && TRANSIENT_ERROR_REGEX.test(msg);
}
