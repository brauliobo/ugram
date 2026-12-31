import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import backend, {BACKEND_EVENTS} from '@backend';

const premiumSnapshot = createObservableSnapshot(false);
const premium = createSnapshotAccessor(premiumSnapshot);
const setPremium = premiumSnapshot.setSnapshot;

let premiumBackendUnsubscribes = null;

export function initPremiumBackendSync() {
  if(premiumBackendUnsubscribes) {
    return () => disposePremiumBackendSync();
  }
  setPremium(backend.session.peekPremium());
  const onAuth = () => {
    backend.session.getPremium().then(setPremium);
  };
  const unsubscribes = [
    backend.events.on(BACKEND_EVENTS.PREMIUM_TOGGLE, setPremium)
  ];
  if(backend.session.peekMyId()) {
    onAuth();
  } else {
    unsubscribes.push(backend.events.on(BACKEND_EVENTS.USER_AUTH, onAuth));
  }
  premiumBackendUnsubscribes = unsubscribes;
  return () => disposePremiumBackendSync();
}

export function disposePremiumBackendSync() {
  if(!premiumBackendUnsubscribes) {
    return;
  }
  const toRun = premiumBackendUnsubscribes;
  premiumBackendUnsubscribes = null;
  for(const unsubscribe of toRun) {
    unsubscribe();
  }
}

export default function usePremium() {
  return premium;
}
