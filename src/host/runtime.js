let hostProxy = null;
const pendingServicePortListeners = new Set();
const pendingSharedUrlListeners = new Set();

export function setHostProxy(proxy) {
  hostProxy = proxy;
  if(!proxy) {
    return;
  }
  if(proxy.serviceMessagePort) {
    for(const entry of pendingServicePortListeners) {
      proxy.serviceMessagePort.addEventListener(entry.name, entry.listener);
      entry.attachedPort = proxy.serviceMessagePort;
    }
    pendingServicePortListeners.clear();
  }
  for(const entry of pendingSharedUrlListeners) {
    entry.unsub = proxy.addSharedObjectURLUpdateListener(entry.listener);
  }
  pendingSharedUrlListeners.clear();
}

export function getHostProxy() {
  return hostProxy;
}

export function requireHostProxy(operation) {
  if(!hostProxy) {
    throw new Error(`Host proxy is not registered (called ${operation})`);
  }
  return hostProxy;
}

export function subscribeHostServicePortEvent(name, listener) {
  if(hostProxy?.serviceMessagePort) {
    const port = hostProxy.serviceMessagePort;
    port.addEventListener(name, listener);
    let active = true;
    return () => {
      if(!active) {
        return;
      }
      active = false;
      port.removeEventListener(name, listener);
    };
  }
  const entry = {name, listener, attachedPort: null};
  pendingServicePortListeners.add(entry);
  let active = true;
  return () => {
    if(!active) {
      return;
    }
    active = false;
    pendingServicePortListeners.delete(entry);
    entry.attachedPort?.removeEventListener(name, listener);
    entry.attachedPort = null;
  };
}

export function subscribeHostSharedObjectURLUpdate(listener) {
  if(hostProxy) {
    return hostProxy.addSharedObjectURLUpdateListener(listener);
  }
  const entry = {listener, unsub: null};
  pendingSharedUrlListeners.add(entry);
  let active = true;
  return () => {
    if(!active) {
      return;
    }
    active = false;
    pendingSharedUrlListeners.delete(entry);
    entry.unsub?.();
    entry.unsub = null;
  };
}
