import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {areSameUnconfirmedAuthorizations} from '@helpers/unconfirmedAuthorizations';
import backend, {BACKEND_EVENTS} from '@backend';

function createUnconfirmedAuthorizationsSource() {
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
    backend.events.on(BACKEND_EVENTS.UNCONFIRMED_AUTHORIZATIONS_UPDATE, (updated) => {
      ++updateVersion;
      observable.setSnapshot(updated);
    });

    const version = updateVersion;
    void backend.account.getUnconfirmedSessions().then((current) => {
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

export const unconfirmedAuthorizationsSource = createUnconfirmedAuthorizationsSource();
