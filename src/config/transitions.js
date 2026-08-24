const Transitions = {
    standard: {
        easing: 'cubic-bezier(.4, .0, .2, 1)',
        duration: { true: 300, false: 250 }
    }
};
export function getTransition(type, forwards = true, keyframes) {
    const transition = Transitions[type];
    if (!forwards && keyframes) {
        keyframes = keyframes.slice().reverse();
    }
    if (typeof (transition.duration) !== 'number') {
        return Object.assign(Object.assign({}, transition), { duration: transition.duration[('' + forwards)], keyframes });
    }
    return Object.assign(Object.assign({}, transition), { keyframes });
}
export default Transitions;
