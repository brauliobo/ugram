export function createObservableSnapshot(initialSnapshot, options = {}) {
  const equals = options.equals || Object.is;
  const listeners = new Set();
  let snapshot = initialSnapshot;

  const getSnapshot = () => snapshot;
  const setSnapshot = (next) => {
    const nextSnapshot = typeof next === 'function' ? next(snapshot) : next;
    if(equals(snapshot, nextSnapshot)) {
      return false;
    }

    snapshot = nextSnapshot;
    [...listeners].forEach((listener) => listener(snapshot));
    return true;
  };

  return {
    getSnapshot,
    setSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      let subscribed = true;
      return () => {
        if(!subscribed) {
          return;
        }

        subscribed = false;
        listeners.delete(listener);
      };
    }
  };
}

export function createSnapshotAccessor(source, select = (snapshot) => snapshot, options = {}) {
  const accessor = () => select(source.getSnapshot());
  accessor.getSnapshot = accessor;
  accessor.subscribe = (listener) => {
    if(!options.shouldNotify) {
      return source.subscribe((snapshot) => listener(select(snapshot)));
    }
    let previous = accessor();
    return source.subscribe((snapshot) => {
      const next = select(snapshot);
      if(!options.shouldNotify(snapshot, previous, next)) {
        return;
      }
      previous = next;
      listener(next);
    });
  };
  return accessor;
}
