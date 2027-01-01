import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import deepEqual from '@helpers/object/deepEqual';
import backend, {BACKEND_EVENTS} from '@backend';

const DEFAULT_AVAILABILITY = Object.freeze({
  ageVerification: false,
  autoArchive: false,
  autoTranslate: false,
  manualTranslate: false,
  passkeys: false,
  premiumGiftAttachMenu: false,
  premiumPurchase: true,
  primaryEditedDate: false
});

const limitsSnapshot = createObservableSnapshot({}, {equals: deepEqual});
const availabilitySnapshot = createObservableSnapshot(DEFAULT_AVAILABILITY, {equals: deepEqual});
const freezeSnapshot = createObservableSnapshot(undefined, {equals: deepEqual});

const limits = createSnapshotAccessor(limitsSnapshot);
const availability = createSnapshotAccessor(availabilitySnapshot);
const freeze = createSnapshotAccessor(freezeSnapshot);

function syncFromPeeks() {
  limitsSnapshot.setSnapshot(backend.session.peekLimits?.() || {});
  availabilitySnapshot.setSnapshot(backend.session.peekAvailability?.() || DEFAULT_AVAILABILITY);
  freezeSnapshot.setSnapshot(backend.session.peekFreeze?.());
}

async function refreshFromBackend() {
  const [nextLimits, nextAvailability, nextFreeze] = await Promise.all([
    backend.session.getLimits(),
    backend.session.getAvailability(),
    backend.session.getFreeze()
  ]);
  limitsSnapshot.setSnapshot(nextLimits);
  availabilitySnapshot.setSnapshot(nextAvailability);
  freezeSnapshot.setSnapshot(nextFreeze);
}

let sessionConfigUnsubscribes = null;

export function initSessionConfigBackendSync() {
  if(sessionConfigUnsubscribes) {
    return () => disposeSessionConfigBackendSync();
  }
  syncFromPeeks();
  const unsubscribes = [
    backend.events.on(BACKEND_EVENTS.SESSION_CONFIG_UPDATE, syncFromPeeks),
    backend.events.on(BACKEND_EVENTS.STATE_CLEARED, syncFromPeeks)
  ];
  if(backend.session.peekMyId()) {
    void refreshFromBackend();
  } else {
    unsubscribes.push(backend.events.on(BACKEND_EVENTS.USER_AUTH, () => {
      void refreshFromBackend();
    }));
  }
  sessionConfigUnsubscribes = unsubscribes;
  return () => disposeSessionConfigBackendSync();
}

export function disposeSessionConfigBackendSync() {
  if(!sessionConfigUnsubscribes) {
    return;
  }
  const toRun = sessionConfigUnsubscribes;
  sessionConfigUnsubscribes = null;
  for(const unsubscribe of toRun) {
    unsubscribe();
  }
}

export {
  availabilitySnapshot as availabilitySource,
  freezeSnapshot as freezeSource,
  limitsSnapshot as limitsSource
};

export function useLimits() {
  return limits;
}

export function useAvailability() {
  return availability;
}

export function useFreeze() {
  return freeze;
}

export function useIsFrozen() {
  return !!freeze();
}
