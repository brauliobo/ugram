export function subscribeByPeer(subscribers) {
  return (listener) => {
    const notify = (peerId) => listener({peerId});
    subscribers.add(notify);
    return () => subscribers.delete(notify);
  };
}

export function buildService(implementedMethods, synchronousMethods = {}) {
  const service = {};
  for(const [method, impl] of Object.entries(implementedMethods)) {
    service[method] = async(...args) => impl(...args);
  }
  return Object.freeze(Object.assign(service, synchronousMethods));
}
