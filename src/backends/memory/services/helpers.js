export function subscribeByPeer(subscribers) {
  return (listener) => {
    const notify = (peerId) => listener({peerId});
    subscribers.add(notify);
    return () => subscribers.delete(notify);
  };
}

export function buildService(domain, context, implementedMethods = {}, synchronousMethods = {}) {
  const ack = Boolean(context?.ack);
  const service = {};

  for(const [method, impl] of Object.entries(implementedMethods)) {
    service[method] = ack ?
      (...args) => ({cached: false, result: Promise.resolve().then(() => impl(...args))}) :
      (...args) => Promise.resolve().then(() => impl(...args));
  }

  return Object.freeze(Object.assign(service, synchronousMethods));
}
