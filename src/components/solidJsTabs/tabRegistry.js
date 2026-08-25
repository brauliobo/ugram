/**
 * Shared route constructor registry.
 *
 * Route constructors are plain slider contracts. Keeping their registry
 * framework-neutral prevents route code from depending on a rendering
 * context provider merely to look up another tab.
 */
export const tabRegistry = {};
