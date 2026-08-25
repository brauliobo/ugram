import createInstanceRegistry from '@helpers/instanceRegistry';

const registry = createInstanceRegistry();

export function setAppSidebarLeft(sidebar) {
  registry.set(sidebar);
}

export function getAppSidebarLeft() {
  return registry.get();
}
