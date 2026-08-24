import liteMode from '@helpers/liteMode';
const $TRANSITION_RAF = Symbol('RAF'), $TRANSITION_TIMEOUT = Symbol('TIMEOUT');
const SetTransition = (options) => {
    const { element, className, forwards, duration, onTransitionEnd, onTransitionStart, useRafs } = options;
    const classNames = className && className.split(' ');
    const timeout = element[$TRANSITION_TIMEOUT];
    const raf = element[$TRANSITION_RAF];
    if (timeout !== undefined) {
        clearTimeout(+timeout);
    }
    // useRafs = undefined;
    // duration = 0;
    if (raf !== undefined) {
        window.cancelAnimationFrame(+raf);
        if (!useRafs) {
            delete element[$TRANSITION_RAF];
        }
    }
    // if(forwards && className && element.classList.contains(className) && !element.classList.contains('animating')) {
    //   return;
    // }
    if (useRafs && liteMode.isAvailable('animations') && duration) {
        element[$TRANSITION_RAF] = '' + window.requestAnimationFrame(() => {
            delete element[$TRANSITION_RAF];
            SetTransition(Object.assign(Object.assign({}, options), { useRafs: useRafs - 1 }));
        });
        return;
    }
    if (forwards && className) {
        element.classList.add(...classNames);
    }
    const afterTimeout = () => {
        delete element[$TRANSITION_TIMEOUT];
        if (!forwards && className) {
            element.classList.remove('backwards', ...classNames);
        }
        element.classList.remove('animating');
        onTransitionEnd === null || onTransitionEnd === void 0 ? void 0 : onTransitionEnd();
    };
    onTransitionStart === null || onTransitionStart === void 0 ? void 0 : onTransitionStart();
    element.classList.toggle('forwards', forwards);
    if (!liteMode.isAvailable('animations') || !duration) {
        element.classList.remove('animating', 'backwards');
        afterTimeout();
        return;
    }
    element.classList.add('animating');
    element.classList.toggle('backwards', !forwards);
    element[$TRANSITION_TIMEOUT] = '' + setTimeout(afterTimeout, duration);
};
export default SetTransition;
