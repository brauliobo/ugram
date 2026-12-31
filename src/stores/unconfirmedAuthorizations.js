import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import {areSameUnconfirmedAuthorizations} from '@helpers/unconfirmedAuthorizations';
import rootScope from '@lib/rootScope';
import backend from '@backend';

export function createUnconfirmedAuthorizationsSource(options) {
  const observable = createObservableSnapshot([], {
    equals: areSameUnconfirmedAuthorizations
  });
  let started = false;
  let updateVersion = 0;

  const start = () => {
    if(started) {
      return;
    }

    started = true;
    options.subscribe((updated) => {
      ++updateVersion;
      observable.setSnapshot(updated);
    });

    const version = updateVersion;
    void options.getCurrent().then((current) => {
      if(version === updateVersion) {
        observable.setSnapshot(current);
      }
    });
  };

  const source = {
    getSnapshot() {
      start();
      return observable.getSnapshot();
    },
    subscribe(listener) {
      start();
      return observable.subscribe(listener);
    }
  };

  return source;
}

const source = createUnconfirmedAuthorizationsSource({
  getCurrent: () => backend.account.getUnconfirmedAuthorizations(),
  subscribe(listener) {
    rootScope.addEventListener('unconfirmed_authorizations_update', listener);
  }
});

const unconfirmedAuthorizations = createSnapshotAccessor(source);

export {source as unconfirmedAuthorizationsSource};
export default unconfirmedAuthorizations;
