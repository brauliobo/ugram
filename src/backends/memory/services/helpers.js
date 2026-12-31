export function buildService(domain, context, implementedMethods = {}, implementedPeeks = {}) {
  const ack = Boolean(context?.ack);
  const service = {};

  for(const [method, impl] of Object.entries(implementedMethods)) {
    service[method] = ack ?
      (...args) => ({cached: false, result: Promise.resolve().then(() => impl(...args))}) :
      (...args) => Promise.resolve().then(() => impl(...args));
  }

  for(const [peekMethod, impl] of Object.entries(implementedPeeks)) {
    service[peekMethod] = impl;
  }

  return Object.freeze(service);
}
