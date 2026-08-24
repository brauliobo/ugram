function isEventValid(eventData) {
    return typeof eventData === 'object' && eventData !== null && 'eventName' in eventData && typeof eventData.eventName === 'string';
}
export function createBroadcastChannelWrapper(name) {
    const broadcastChannel = new BroadcastChannel(name);
    const listeners = new Map();
    broadcastChannel.onmessage = (event) => {
        const data = event.data;
        if (!isEventValid(data)) {
            return;
        }
        const { eventName, payload } = data;
        const listenersForEvent = listeners.get(eventName);
        if (listenersForEvent) {
            listenersForEvent.forEach(listener => listener(payload));
        }
    };
    return {
        on: (inEventName, listener) => {
            const eventName = inEventName;
            const listenersForEvent = listeners.get(eventName);
            if (listenersForEvent) {
                listenersForEvent.push(listener);
            }
            else {
                listeners.set(eventName, [listener]);
            }
            const remove = () => {
                const listenersForEvent = listeners.get(eventName);
                if (listenersForEvent) {
                    const index = listenersForEvent.indexOf(listener);
                    if (index !== -1) {
                        listenersForEvent.splice(index, 1);
                    }
                }
            };
            return remove;
        },
        emit: (eventName, payload) => {
            broadcastChannel.postMessage({ eventName, payload });
        },
        emitVoid: (eventName) => {
            broadcastChannel.postMessage({ eventName });
        },
        close: () => {
            broadcastChannel.close();
        }
    };
}
