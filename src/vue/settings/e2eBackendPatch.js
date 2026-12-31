import {
  getActiveProvider,
  hasActiveProvider,
  registerProvider,
  setActiveProvider,
  unregisterProvider
} from '@backend';

let nextProviderId = 0;

export function patchE2eBackend(domainOverrides = {}) {
  if(!hasActiveProvider()) {
    return () => {};
  }
  const baseProvider = getActiveProvider();
  const id = `e2e-override-${++nextProviderId}`;
  const provider = {
    id,
    capabilities: baseProvider.capabilities,
    createService(domain, context) {
      const baseService = baseProvider.createService(domain, context);
      const overrides = domainOverrides[domain];
      if(!overrides || typeof overrides !== 'object') {
        return baseService;
      }
      return {...baseService, ...overrides};
    },
    ...(baseProvider.model ? {model: baseProvider.model} : {}),
    ...(baseProvider.events ? {events: baseProvider.events} : {}),
    ...(baseProvider.constants ? {constants: baseProvider.constants} : {})
  };
  registerProvider(provider, {activate: true});
  let restored = false;
  return () => {
    if(restored) return;
    restored = true;
    setActiveProvider(baseProvider.id);
    unregisterProvider(id);
  };
}
