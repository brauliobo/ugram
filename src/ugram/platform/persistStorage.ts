export async function requestPersistentStorage() {
  if(typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return {persisted: false, newlyGranted: false};
  }

  const wasPersisted = await navigator.storage.persisted?.() ?? false;
  const persisted = wasPersisted || await navigator.storage.persist();
  return {persisted, newlyGranted: persisted && !wasPersisted};
}
