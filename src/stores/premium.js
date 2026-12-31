import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import rootScope from '@lib/rootScope';
import backend from '@backend';

const premiumSnapshot = createObservableSnapshot(rootScope.premium);
const premium = createSnapshotAccessor(premiumSnapshot);
const setPremium = premiumSnapshot.setSnapshot;

const onAuth = () => {
  backend.session.getPremium().then(setPremium);
};

rootScope.addEventListener('premium_toggle', setPremium);
if(rootScope.myId) {
  onAuth();
}
else {
  rootScope.addEventListener('user_auth', onAuth);
}

export default function usePremium() {
  return premium;
}
