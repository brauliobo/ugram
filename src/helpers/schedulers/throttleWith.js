// * Jolly Cobra's schedulers
export default function throttleWith(schedulerFn, fn, shouldRunFirst = false) {
    let isPending;
    let waiting;
    let args;
    const ret = (..._args) => {
        isPending = true;
        args = _args;
        if (waiting) {
            return;
        }
        if (shouldRunFirst) {
            isPending = false;
            // @ts-ignore
            fn(...args);
        }
        const _waiting = waiting = Math.random();
        schedulerFn(() => {
            if (waiting !== _waiting) {
                return;
            }
            ret.clear();
            if (!isPending) {
                return;
            }
            isPending = false;
            // @ts-ignore
            fn(...args);
        });
    };
    ret.clear = () => {
        waiting = undefined;
    };
    return ret;
}
