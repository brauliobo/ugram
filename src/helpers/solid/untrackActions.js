import { untrack } from 'solid-js';
export default function untrackActions(actions) {
    for (const action in actions) {
        // @ts-ignore
        const callback = actions[action];
        // @ts-ignore
        actions[action] = (...args) => {
            // console.log('action', action, args);
            return untrack(() => callback(...args));
        };
    }
    return actions;
}
