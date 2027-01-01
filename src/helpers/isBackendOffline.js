import backend from '@backend';

export default async function isBackendOffline() {
  if(typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  try {
    return (await backend.session.getConnectionStatus()).offline;
  } catch{
    return false;
  }
}
