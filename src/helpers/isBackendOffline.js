import backend from '@backend';
import {ConnectionState} from '@backend/model';

export default async function isBackendOffline() {
  if(typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  try {
    const status = await backend.session.getConnectionStatus();
    if(typeof status?.offline === 'boolean') {
      return status.offline;
    }
    return status?.status === ConnectionState.CLOSED || status?.status === ConnectionState.TIMED_OUT;
  } catch{
    return false;
  }
}
