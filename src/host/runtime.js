let hostProxy = null;

export function setHostProxy(proxy) {
  hostProxy = proxy;
}

export function requireHostProxy(operation) {
  if(!hostProxy) {
    throw new Error(`Host proxy is not registered (called ${operation})`);
  }
  return hostProxy;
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
