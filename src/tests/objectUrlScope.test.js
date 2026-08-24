var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const mocks = vi.hoisted(() => ({
    invoke: vi.fn(),
    invokeVoid: vi.fn()
}));
vi.mock('@lib/apiManagerProxy', () => ({
    default: {
        addSharedObjectURLUpdateListener: vi.fn(),
        invoke: mocks.invoke,
        invokeVoid: mocks.invokeVoid
    }
}));
import { ObjectURLScope, pinObjectURL } from '@helpers/objectUrl';
let nextURL = 0;
const createObjectURL = vi.fn(() => `blob:test/local-${++nextURL}`);
const revokeObjectURL = vi.fn();
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;
function setURLMethod(name, value) {
    Object.defineProperty(URL, name, { configurable: true, value });
}
function getPinUpdates() {
    return mocks.invokeVoid.mock.calls.flatMap(([method, updates]) => {
        return method === 'updateObjectURLPins' ? updates : [];
    });
}
beforeAll(() => {
    setURLMethod('createObjectURL', createObjectURL);
    setURLMethod('revokeObjectURL', revokeObjectURL);
});
beforeEach(() => {
    nextURL = 0;
    vi.clearAllMocks();
});
afterAll(() => {
    setURLMethod('createObjectURL', originalCreateObjectURL);
    setURLMethod('revokeObjectURL', originalRevokeObjectURL);
});
describe('ObjectURLScope', () => {
    it('creates, adds, releases and disposes local URLs once', () => {
        const scope = new ObjectURLScope();
        const created = scope.create(new Blob(['created']));
        scope.add('blob:test/added');
        scope.add('blob:test/added');
        scope.add('https://example.com/image.jpg');
        scope.release(created);
        scope.release(created);
        scope.dispose();
        expect(createObjectURL).toHaveBeenCalledOnce();
        expect(revokeObjectURL.mock.calls).toEqual([
            [created],
            ['blob:test/added']
        ]);
    });
});
describe('object URL pins', () => {
    it('batches same-microtask pins and unpins into a single ordered update', () => __awaiter(void 0, void 0, void 0, function* () {
        const unpinFirst = pinObjectURL('blob:test/first');
        pinObjectURL('blob:test/second');
        unpinFirst();
        yield Promise.resolve();
        expect(mocks.invokeVoid).toHaveBeenCalledOnce();
        expect(getPinUpdates()).toEqual([
            { url: 'blob:test/first', active: true },
            { url: 'blob:test/second', active: true },
            { url: 'blob:test/first', active: false }
        ]);
    }));
    it('unpins only once for repeated releases, in a later flush', () => __awaiter(void 0, void 0, void 0, function* () {
        const unpin = pinObjectURL('blob:test/idempotent');
        yield Promise.resolve();
        unpin();
        unpin();
        yield Promise.resolve();
        unpin();
        yield Promise.resolve();
        expect(mocks.invokeVoid).toHaveBeenCalledTimes(2);
        expect(getPinUpdates()).toEqual([
            { url: 'blob:test/idempotent', active: true },
            { url: 'blob:test/idempotent', active: false }
        ]);
    }));
    it('ignores non-object URLs', () => __awaiter(void 0, void 0, void 0, function* () {
        const unpin = pinObjectURL('https://example.com/image.jpg');
        unpin();
        yield Promise.resolve();
        expect(mocks.invokeVoid).not.toHaveBeenCalled();
    }));
});
