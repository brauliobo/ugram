import {getInputPasskeyCredential} from '@appManagers/utils/account/getInputPasskeyResponse';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import backend from '@backend';

function upsertPasskey(passkeys, passkey) {
  return [passkey, ...passkeys.filter((item) => item.id !== passkey.id)];
}

async function createBrowserCredential(registrationOptions) {
  const options = JSON.parse(registrationOptions.options.data).publicKey;
  const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(options);
  return navigator.credentials.create({publicKey});
}

export function createPasskeysController(options) {
  const observable = createObservableSnapshot({
    passkeys: [],
    maxPasskeys: Number.POSITIVE_INFINITY,
    loading: false,
    loaded: false,
    creating: false,
    deletingIds: new Set(),
    error: undefined
  });
  const deletePromises = new Map();
  let disposed = false;
  let loadPromise;
  let mutationVersion = 0;
  let operationVersion = 0;
  let pendingRegistrations = 0;

  const update = (next) => {
    if(disposed) {
      return;
    }
    observable.setSnapshot((snapshot) => ({...snapshot, ...next}));
  };
  const beginOperation = () => {
    const version = ++operationVersion;
    update({error: undefined});
    return version;
  };
  const failOperation = (version, error) => {
    if(version === operationVersion) {
      update({error});
    }
  };

  const controller = {
    getSnapshot: observable.getSnapshot,
    subscribe(listener) {
      listener(observable.getSnapshot());
      return observable.subscribe(listener);
    },
    load() {
      if(loadPromise) {
        return loadPromise;
      }
      const version = mutationVersion;
      update({loading: true, error: undefined});
      loadPromise = Promise.all([
        backend.account.getPasskeys(),
        options.getMaxPasskeys ? options.getMaxPasskeys() : Number.POSITIVE_INFINITY
      ]).then(([result, maxPasskeys]) => {
        if(disposed) {
          return;
        }
        update({
          passkeys: version === mutationVersion ? result.passkeys : observable.getSnapshot().passkeys,
          maxPasskeys,
          loading: false,
          loaded: true
        });
      }).catch((error) => {
        if(!disposed) {
          update({loading: false, loaded: true, error});
        }
        throw error;
      }).finally(() => {
        loadPromise = undefined;
      });
      return loadPromise;
    },
    async register() {
      const version = beginOperation();
      ++pendingRegistrations;
      update({creating: true});
      try {
        const registrationOptions = await backend.account.initPasskeyRegistration();
        const credential = await (options.createCredential || createBrowserCredential)(registrationOptions);
        const passkey = await backend.account.registerPasskey(getInputPasskeyCredential(credential));
        if(!disposed) {
          ++mutationVersion;
          update({passkeys: upsertPasskey(observable.getSnapshot().passkeys, passkey)});
        }
        return passkey;
      } catch(error) {
        failOperation(version, error);
        throw error;
      } finally {
        --pendingRegistrations;
        update({creating: pendingRegistrations > 0});
      }
    },
    delete(id) {
      const existing = deletePromises.get(id);
      if(existing) {
        return existing;
      }
      const version = beginOperation();
      const deletingIds = new Set(observable.getSnapshot().deletingIds).add(id);
      update({deletingIds});
      const promise = backend.account.deletePasskey(id).then((result) => {
        if(!disposed) {
          ++mutationVersion;
          update({passkeys: observable.getSnapshot().passkeys.filter((item) => item.id !== id)});
        }
        return result;
      }).catch((error) => {
        failOperation(version, error);
        throw error;
      }).finally(() => {
        deletePromises.delete(id);
        if(!disposed) {
          const nextDeletingIds = new Set(observable.getSnapshot().deletingIds);
          nextDeletingIds.delete(id);
          update({deletingIds: nextDeletingIds});
        }
      });
      deletePromises.set(id, promise);
      return promise;
    },
    update(passkey) {
      ++mutationVersion;
      update({passkeys: upsertPasskey(observable.getSnapshot().passkeys, passkey)});
    },
    clearError() {
      update({error: undefined});
    },
    dispose() {
      disposed = true;
      deletePromises.clear();
    }
  };
  return controller;
}
