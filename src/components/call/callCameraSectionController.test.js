var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it, vi } from 'vitest';
vi.mock('@lib/calls/applyDeviceToActiveCall', () => ({ default: vi.fn() }));
import { createCallCameraSectionController, createCallCameraSectionState } from '@components/call/callCameraSectionController';
function createSettingsAdapter() {
    const settings = { callDevices: { cameraId: '' } };
    const adapter = {
        getSnapshot: () => settings,
        set: vi.fn(),
        setPath: vi.fn((path, value) => __awaiter(this, void 0, void 0, function* () {
            if (path[0] === 'callDevices' && path[1] === 'cameraId')
                settings.callDevices.cameraId = String(value);
        })),
        subscribe: vi.fn(() => () => { })
    };
    return { adapter, settings };
}
function deferred() {
    let resolve;
    const promise = new Promise((resolvePromise) => {
        resolve = resolvePromise;
    });
    return { promise, resolve: resolve };
}
function createMediaDevices() {
    return {
        enumerateDevices: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return []; })),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
    };
}
describe('call camera section controller', () => {
    it('disposes an in-flight preview acquisition when the Vue owner unmounts', () => __awaiter(void 0, void 0, void 0, function* () {
        const pending = deferred();
        const acquisition = {
            promise: pending.promise,
            dispose: vi.fn()
        };
        const { adapter } = createSettingsAdapter();
        const state = createCallCameraSectionState(adapter.getSnapshot());
        const controller = createCallCameraSectionController({
            state,
            settingsAdapter: adapter,
            mediaDevices: createMediaDevices(),
            acquireStream: vi.fn(() => acquisition),
            getVideoConstraints: vi.fn((deviceId) => ({ deviceId })),
            applyDeviceToActiveCall: vi.fn()
        });
        controller.start();
        controller.dispose();
        pending.resolve({});
        yield pending.promise;
        expect(acquisition.dispose).toHaveBeenCalledOnce();
        expect(state.previewStream).toBeUndefined();
    }));
    it('applies a selected camera immediately and restarts the preview', () => __awaiter(void 0, void 0, void 0, function* () {
        const firstStream = {};
        const secondStream = {};
        const first = { promise: Promise.resolve(firstStream), dispose: vi.fn() };
        const second = { promise: Promise.resolve(secondStream), dispose: vi.fn() };
        const acquireStream = vi.fn()
            .mockReturnValueOnce(first)
            .mockReturnValueOnce(second);
        const applyDeviceToActiveCall = vi.fn();
        const { adapter, settings } = createSettingsAdapter();
        const state = createCallCameraSectionState(adapter.getSnapshot());
        const controller = createCallCameraSectionController({
            state,
            settingsAdapter: adapter,
            mediaDevices: createMediaDevices(),
            acquireStream,
            getVideoConstraints: vi.fn((deviceId) => ({ deviceId })),
            applyDeviceToActiveCall
        });
        controller.start();
        yield Promise.resolve();
        controller.setCamera('camera-b');
        yield Promise.resolve();
        yield Promise.resolve();
        expect(first.dispose).toHaveBeenCalledOnce();
        expect(applyDeviceToActiveCall).toHaveBeenCalledWith('camera', 'camera-b');
        expect(settings.callDevices.cameraId).toBe('camera-b');
        expect(state.previewStream).toBe(secondStream);
        controller.dispose();
        expect(second.dispose).toHaveBeenCalledOnce();
    }));
    it('synchronizes an externally changed camera and restarts its preview', () => __awaiter(void 0, void 0, void 0, function* () {
        const first = { promise: Promise.resolve({}), dispose: vi.fn() };
        const second = { promise: Promise.resolve({}), dispose: vi.fn() };
        const acquireStream = vi.fn()
            .mockReturnValueOnce(first)
            .mockReturnValueOnce(second);
        const { adapter } = createSettingsAdapter();
        const state = createCallCameraSectionState(adapter.getSnapshot());
        const controller = createCallCameraSectionController({
            state,
            settingsAdapter: adapter,
            mediaDevices: createMediaDevices(),
            acquireStream,
            getVideoConstraints: vi.fn((deviceId) => ({ deviceId })),
            applyDeviceToActiveCall: vi.fn()
        });
        controller.start();
        yield Promise.resolve();
        controller.syncSettings({ callDevices: { cameraId: 'camera-external' } });
        yield Promise.resolve();
        expect(state.cameraId).toBe('camera-external');
        expect(first.dispose).toHaveBeenCalledOnce();
        expect(acquireStream).toHaveBeenCalledTimes(2);
        controller.dispose();
    }));
});
