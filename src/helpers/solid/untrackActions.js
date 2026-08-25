export default function untrackActions(actions) {
    for (const action in actions) {
        const callback = actions[action];
        actions[action] = (...args) => callback(...args);
    }
    return actions;
}
