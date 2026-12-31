import backend from '@backend';

export function patchE2eBackend(domainOverrides = {}) {
  const originals = [];
  for(const [domain, methods] of Object.entries(domainOverrides)) {
    if(!methods || typeof methods !== 'object') continue;
    const service = backend[domain];
    if(!service) continue;
    for(const [method, impl] of Object.entries(methods)) {
      if(typeof impl === 'function') {
        originals.push([service, method, service[method]]);
        service[method] = impl;
      }
    }
  }
  return () => {
    for(let i = originals.length - 1; i >= 0; --i) {
      const [service, method, original] = originals[i];
      service[method] = original;
    }
    originals.length = 0;
  };
}
