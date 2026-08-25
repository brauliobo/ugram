let activeCollector;

export function createPromiseCollector() {
  const promises = [];
  let collecting = true;
  return {
    onCollect(promise) {
      if(collecting) promises.push(promise);
    },
    await() {
      collecting = false;
      return Promise.all(promises);
    },
    collect(promise) {
      if(collecting) promises.push(promise);
    }
  };
}

export function withPromiseCollectorContext(collector, callback) {
  const previous = activeCollector;
  activeCollector = collector;
  try {
    return callback();
  }
  finally {
    activeCollector = previous;
  }
}

export const PromiseCollector = (props = {}) => {
  const collector = {collect: props.onCollect || (() => {})};
  return withPromiseCollectorContext(collector, () => typeof props.children === 'function' ? props.children() : props.children);
};
PromiseCollector.createHelper = createPromiseCollector;

export const usePromiseCollector = () => activeCollector || {collect: () => {}};
