export default function asyncThrottle(callback, timeoutMs
// shouldRunFirst = false // TO BE IMPLEMENTED:) but default to false
) {
    let lastArgs;
    let timeoutId;
    let wasCalledWhileRunning = false;
    function runAfterTimeout() {
        timeoutId = self.setTimeout(() => {
            var _a;
            wasCalledWhileRunning = false; // reset before executing callback
            (_a = callback(...lastArgs)) === null || _a === void 0 ? void 0 : _a.then(() => {
                timeoutId = undefined;
                if (wasCalledWhileRunning)
                    runAfterTimeout();
            });
        }, timeoutMs);
    }
    const result = (...args) => {
        lastArgs = args;
        wasCalledWhileRunning = true;
        if (timeoutId)
            return;
        runAfterTimeout();
    };
    result.clear = () => {
        self.clearTimeout(timeoutId);
        lastArgs = undefined;
        timeoutId = undefined;
        wasCalledWhileRunning = false;
    };
    return result;
}
