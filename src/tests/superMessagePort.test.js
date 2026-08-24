var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import SuperMessagePort from '@lib/superMessagePort';
class StructuredClonePort {
    constructor() {
        this.listeners = new Set();
    }
    addEventListener(type, listener) {
        if (type === 'message') {
            this.listeners.add(listener);
        }
    }
    removeEventListener(type, listener) {
        if (type === 'message') {
            this.listeners.delete(listener);
        }
    }
    postMessage(value, options) {
        if (this.postMessageError) {
            throw this.postMessageError;
        }
        const transfer = Array.isArray(options) ? options : options === null || options === void 0 ? void 0 : options.transfer;
        const cloned = structuredClone(value, (transfer === null || transfer === void 0 ? void 0 : transfer.length) ? { transfer } : undefined);
        queueMicrotask(() => {
            var _a;
            const event = {
                currentTarget: this.peer,
                data: cloned,
                source: null
            };
            (_a = this.peer) === null || _a === void 0 ? void 0 : _a.dispatch(event);
        });
    }
    dispatch(event) {
        this.listeners.forEach((listener) => listener(event));
    }
}
class TestMessagePort extends SuperMessagePort {
    connect(port) {
        this.attachListenPort(port);
        this.sendPorts.push(port);
    }
    get awaitingCount() {
        return Object.keys(this.awaiting).length;
    }
    postMessage(port, task) {
        const ports = Array.isArray(port) ? port : [port];
        ports.forEach((port) => port.postMessage(task, task.transfer));
    }
}
function createPair() {
    const clientPort = new StructuredClonePort();
    const workerPort = new StructuredClonePort();
    clientPort.peer = workerPort;
    workerPort.peer = clientPort;
    const client = new TestMessagePort();
    const worker = new TestMessagePort();
    client.connect(clientPort);
    worker.connect(workerPort);
    return { client, worker, clientPort, workerPort };
}
describe('SuperMessagePort structured-clone failures', () => {
    test('degrades an uncloneable batch and keeps cloneable sibling invokes alive', () => __awaiter(void 0, void 0, void 0, function* () {
        const { client, worker } = createPair();
        worker.addEventListener('call', (payload) => payload.value);
        const badPromise = client.invoke('call', {
            kind: 'value',
            value: () => { }
        });
        const goodPromise = client.invoke('call', {
            kind: 'value',
            value: 'ok'
        });
        yield Promise.all([
            expect(badPromise).rejects.toMatchObject({ type: 'DATA_CLONE_ERROR' }),
            expect(goodPromise).resolves.toBe('ok')
        ]);
        expect(client.awaitingCount).toBe(0);
    }));
    test('replaces uncloneable result and cached ack payloads with clone-safe errors', () => __awaiter(void 0, void 0, void 0, function* () {
        const { client, worker } = createPair();
        worker.addEventListener('call', (payload) => {
            return payload.kind === 'badResult' ? () => { } : payload.value;
        });
        const resultPromise = client.invoke('call', { kind: 'badResult' });
        const ackPromise = client.invoke('call', { kind: 'badResult' }, true);
        yield Promise.all([
            expect(resultPromise).rejects.toMatchObject({ type: 'DATA_CLONE_ERROR' }),
            expect(ackPromise).rejects.toMatchObject({ type: 'DATA_CLONE_ERROR' })
        ]);
        expect(client.awaitingCount).toBe(0);
    }));
    test('preserves transferable results and drops only an uncloneable void invoke', () => __awaiter(void 0, void 0, void 0, function* () {
        const { client, worker } = createPair();
        const received = [];
        worker.addEventListener('call', () => {
            const buffer = new Uint8Array([1, 2, 3]).buffer;
            return new SuperMessagePort.TransferableResult(buffer, [buffer]);
        });
        worker.addEventListener('notify', ({ value }) => {
            received.push(value);
        });
        client.invokeVoid('notify', { value: () => { } });
        client.invokeVoid('notify', { value: 'ok' });
        const result = yield client.invoke('call', { kind: 'transfer' });
        expect([...new Uint8Array(result)]).toEqual([1, 2, 3]);
        yield vi.waitFor(() => expect(received).toEqual(['ok']));
        expect(client.awaitingCount).toBe(0);
    }));
    test('rejects an invoke locally when a closed port cannot accept its batch', () => __awaiter(void 0, void 0, void 0, function* () {
        const { client, clientPort } = createPair();
        const error = new Error('MessagePort is closed');
        error.name = 'InvalidStateError';
        clientPort.postMessageError = error;
        const promise = client.invoke('call', {
            kind: 'value',
            value: 'never delivered'
        });
        yield expect(promise).rejects.toBe(error);
        expect(client.awaitingCount).toBe(0);
    }));
});
