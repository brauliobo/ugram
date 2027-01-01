let hostProxy = null;

export function setHostProxy(proxy) {
  hostProxy = proxy;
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
