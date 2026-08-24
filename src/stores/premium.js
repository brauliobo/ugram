import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import rootScope from '@lib/rootScope';

const premiumSnapshot = createObservableSnapshot(rootScope.premium);
const premium = createSnapshotAccessor(premiumSnapshot);
const setPremium = premiumSnapshot.setSnapshot;

const onAuth = () => {
  rootScope.managers.rootScope.getPremium().then(setPremium);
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
