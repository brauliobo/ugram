import { getOwner, runWithOwner } from 'solid-js';
export function withCurrentOwner(fn) {
    const owner = getOwner();
    return (...args) => {
        return runWithOwner(owner, () => fn(...args));
    };
}
