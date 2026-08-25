/**
 * A tiny getter/setter pair for imperative runtime state.
 * UI code that needs reactivity should own that reactivity at its framework boundary.
 */
export default function createUnifiedSignal(...args) {
    let value = args[0];
    return (...nextArgs) => {
        if(!nextArgs.length) {
            return value;
        }

        const next = nextArgs[0];
        value = typeof next === 'function' ? next(value) : next;
        return value;
    };
}
