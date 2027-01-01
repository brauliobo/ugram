import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import deepEqual from '@helpers/object/deepEqual';
import {DEFAULT_SESSION_AVAILABILITY, DEFAULT_SESSION_LIMITS} from '@backend/constants';
import backend, {BACKEND_EVENTS} from '@backend';

const limitsSnapshot = createObservableSnapshot(DEFAULT_SESSION_LIMITS, {equals: deepEqual});
const availabilitySnapshot = createObservableSnapshot(DEFAULT_SESSION_AVAILABILITY, {equals: deepEqual});
const freezeSnapshot = createObservableSnapshot(undefined, {equals: deepEqual});

const limits = createSnapshotAccessor(limitsSnapshot);
const availability = createSnapshotAccessor(availabilitySnapshot);
const freeze = createSnapshotAccessor(freezeSnapshot);

function syncFromPeeks() {
  limitsSnapshot.setSnapshot(backend.session.peekLimits());
  availabilitySnapshot.setSnapshot(backend.session.peekAvailability());
  freezeSnapshot.setSnapshot(backend.session.peekFreeze());
}

let sessionConfigUnsubscribe = null;

export function initSessionConfigBackendSync() {
  if(sessionConfigUnsubscribe) {
    return () => disposeSessionConfigBackendSync();
  }
  syncFromPeeks();
  sessionConfigUnsubscribe = backend.events.on(BACKEND_EVENTS.SESSION_CONFIG_UPDATE, syncFromPeeks);
  return () => disposeSessionConfigBackendSync();
}

export function disposeSessionConfigBackendSync() {
  if(!sessionConfigUnsubscribe) {
    return;
  }
  const unsubscribe = sessionConfigUnsubscribe;
  sessionConfigUnsubscribe = null;
  unsubscribe();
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
