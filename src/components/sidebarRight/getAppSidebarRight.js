import createInstanceRegistry from '@helpers/instanceRegistry';

const registry = createInstanceRegistry();

export function setAppSidebarRight(sidebar) {
  registry.set(sidebar);
}

export function getAppSidebarRight() {
  return registry.get();
}
