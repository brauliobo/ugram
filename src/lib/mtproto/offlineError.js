/**
 * Returns true when an API / transport error represents an offline or
 * request-timeout condition.
 */
export function isOfflineError(error) {
  if(!error) {
    return false;
  }
  const type = typeof error === 'string' ? error : error.type;
  return type === 'OFFLINE' || type === 'REQUEST_TIMEOUT';
}
