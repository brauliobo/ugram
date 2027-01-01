export let hostOperations;

export function setHostOperations(operations) {
  hostOperations = operations;
}

let hostProxy = null;
let historySource = null;

export function setHostProxy(proxy) {
  hostProxy = proxy;
}

export function setHistorySource(source) {
  historySource = source;
}

export function requireHostProxy(operation) {
  if(!hostProxy) {
    throw new Error(`Host proxy is not registered (called ${operation})`);
  }
  return hostProxy;
}

// ServiceWorker registration may be absent (e.g. Modes.noServiceWorker, insecure context, or headless tests).
export function getServiceMessagePort(operation) {
  return requireHostProxy(operation).serviceMessagePort || null;
}

export function requireHistorySource(operation) {
  if(!historySource) {
    throw new Error(`History source is not registered (called ${operation})`);
  }
  return historySource;
}

export function subscribeTargetEvent(target, name, listener) {
  if(!target) {
    throw new Error(`Event target is missing (subscribing ${name})`);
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
