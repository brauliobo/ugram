let hostProxy = null;
let historySource = null;

export function setHostProxy(proxy) {
  hostProxy = proxy;
}

export function setHistorySource(source) {
  historySource = source;
}

export function getHistorySource() {
  return historySource;
}

export function requireHostProxy(operation) {
  if(!hostProxy) {
    throw new Error(`Host proxy is not registered (called ${operation})`);
  }
  return hostProxy;
}

export function requireHistorySource(operation) {
  if(!historySource) {
    throw new Error(`History source is not registered (called ${operation})`);
  }
  return historySource;
}

export function subscribeTargetEvent(target, name, listener) {
  if(!target) {
    return () => {};
  }
  target.addEventListener(name, listener);
  let active = true;
  return () => {
    if(!active) {
      return;
    }
    active = false;
    target.removeEventListener(name, listener);
  };
}
