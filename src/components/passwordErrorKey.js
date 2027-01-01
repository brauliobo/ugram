import backend from '@backend';
import {BackendErrorKind} from '@backend/model';

export default function passwordErrorKey(error) {
  const kind = backend.model.error.kind(error);
  if(kind === BackendErrorKind.INVALID_PASSWORD) return 'Login.InvalidPassword';
  if(kind === BackendErrorKind.RATE_LIMIT) return 'PasscodeLock.TooManyAttempts';
  if(kind === BackendErrorKind.OWNERSHIP_UNAVAILABLE) return 'ChatOwnershipNotAvailable';
  if(kind === BackendErrorKind.ADMIN_LIMIT) return 'ChatOwnershipTransferError';
  return 'Error.AnError';
}
