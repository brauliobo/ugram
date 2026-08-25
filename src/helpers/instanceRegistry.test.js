import {describe, expect, it} from 'vitest';
import createInstanceRegistry from '@helpers/instanceRegistry';

describe('instance registry', () => {
  it('waits for initialization and returns the registered instance', async() => {
    const registry = createInstanceRegistry();
    const pending = registry.get();
    const instance = {};

    registry.set(instance);

    await expect(pending).resolves.toBe(instance);
    await expect(registry.get()).resolves.toBe(instance);
  });
});
