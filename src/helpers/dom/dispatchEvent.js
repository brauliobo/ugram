export const getSimulatedEvent = (name) => new Event(name, { bubbles: true, cancelable: true });
export default function simulateEvent(elem, name) {
    const event = getSimulatedEvent(name);
    elem.dispatchEvent(event);
}
