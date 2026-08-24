import bigInt from 'big-integer';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import rootScope from '@lib/rootScope';

const createBalanceAccessor = (source, ton) => createSnapshotAccessor(source, ({balance, reserved}) => {
  if(balance === undefined) {
    return undefined;
  }

  return ton ? bigInt(balance).minus(reserved).toString() : +balance - reserved;
});

export function createStarsStore(options) {
  const starsSource = createObservableSnapshot({balance: undefined, reserved: 0});
  const tonSource = createObservableSnapshot({balance: undefined, reserved: 0});
  const hasTonTransactionsSource = createObservableSnapshot(false);
  const stars = createBalanceAccessor(starsSource, false);
  const tonBalance = createBalanceAccessor(tonSource, true);
  const hasTonTransactions = createSnapshotAccessor(hasTonTransactionsSource);
  let started = false;
  let starsRequested = false;
  let tonRequested = false;
  let starsVersion = 0;
  let tonVersion = 0;
  let unsubscribe;

  const getSource = (ton) => ton ? tonSource : starsSource;
  const updateBalance = (ton, balance, fulfilledReservedStars = 0) => {
    getSource(ton).setSnapshot((current) => ({
      balance,
      reserved: fulfilledReservedStars ? Math.max(0, current.reserved - fulfilledReservedStars) : current.reserved
    }));

    if(ton) {
      hasTonTransactionsSource.setSnapshot(true);
    }
  };

  const onBalance = ({balance, fulfilledReservedStars, ton}) => {
    if(ton) {
      ++tonVersion;
    }
    else {
      ++starsVersion;
    }

    updateBalance(ton, balance, fulfilledReservedStars);
  };

  const start = () => {
    if(started) {
      return;
    }

    started = true;
    unsubscribe = options.subscribe(onBalance);
  };

  const fetchStars = () => {
    if(starsRequested) {
      return;
    }

    starsRequested = true;
    const requestVersion = starsVersion;
    void options.getStarsStatus().then((starsStatus) => {
      if(requestVersion === starsVersion) {
        updateBalance(false, options.formatStarsAmount(starsStatus.balance));
      }
    }).catch(() => {});
  };

  const fetchTonBalance = () => {
    if(tonRequested) {
      return;
    }

    tonRequested = true;
    const requestVersion = tonVersion;
    void options.getStarsStatusTon().then((starsStatus) => {
      if(requestVersion !== tonVersion) {
        return;
      }

      tonSource.setSnapshot((current) => ({
        balance: starsStatus.balance.amount,
        reserved: current.reserved
      }));
      hasTonTransactionsSource.setSnapshot(!!starsStatus.history?.length);
    }).catch(() => {});
  };

  const useStars = (ton = false) => {
    start();
    (ton ? fetchTonBalance : fetchStars)();
    return ton ? tonBalance : stars;
  };

  const setReservedStars = (nextReserved) => {
    starsSource.setSnapshot((current) => ({
      ...current,
      reserved: typeof nextReserved === 'function' ? nextReserved(current.reserved) : nextReserved
    }));
  };

  const prefetchStars = (middleware) => {
    const balance = useStars();
    if(balance() !== undefined) {
      return balance();
    }

    return new Promise((resolve) => {
      const unsubscribeBalance = balance.subscribe((nextBalance) => {
        if(nextBalance === undefined) {
          return;
        }

        unsubscribeBalance();
        resolve(nextBalance);
      });
      middleware.onClean(unsubscribeBalance);
    });
  };

  return {
    hasTonTransactions,
    prefetchStars,
    setReservedStars,
    useStars,
    dispose() {
      unsubscribe?.();
      unsubscribe = undefined;
      started = false;
    }
  };
}

const starsStore = createStarsStore({
  formatStarsAmount,
  getStarsStatus: () => rootScope.managers.appPaymentsManager.getStarsStatus(true),
  getStarsStatusTon: () => rootScope.managers.appPaymentsManager.getStarsStatusTon(true),
  subscribe(listener) {
    rootScope.addEventListener('stars_balance', listener);
    return () => rootScope.removeEventListener('stars_balance', listener);
  }
});

export const hasTonTransactions = starsStore.hasTonTransactions;
export const prefetchStars = starsStore.prefetchStars;
export const setReservedStars = starsStore.setReservedStars;
export default starsStore.useStars;
