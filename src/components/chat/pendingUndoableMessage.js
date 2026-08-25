import { setReservedStars } from '@stores/stars';
function createValueSignal(initialValue) {
    let value = initialValue;
    const read = () => value;
    const write = (nextValue) => {
        value = typeof nextValue === 'function' ? nextValue(value) : nextValue;
        return value;
    };
    return [read, write];
}
const createPendingUndoableMessage = () => {
    const [messageCount, setMessageCount] = createValueSignal(0);
    const [sendTime, setSendTime] = createValueSignal(0);
    const [reserved, setReserved] = createValueSignal(0);
    let abortController = new AbortController;
    let disposed = false;
    return {
        timeoutId: 0,
        messageCount,
        setMessageCount,
        sendTime,
        setSendTime,
        reserved,
        setReserved,
        abort() {
            abortController.abort();
        },
        get signal() {
            return abortController.signal;
        },
        softReset() {
            self.clearTimeout(this.timeoutId);
            this.timeoutId = 0;
            abortController = new AbortController;
        },
        resetGlobalReserved() {
            setReservedStars(prev => prev - reserved());
        },
        reset() {
            this.softReset();
            setSendTime(0);
            setMessageCount(0);
            setReserved(0);
        },
        dispose() {
            if(disposed) {
                return;
            }
            disposed = true;
            this.reset();
        }
    };
};
export default createPendingUndoableMessage;
