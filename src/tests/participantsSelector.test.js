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
const mocks = vi.hoisted(() => ({
    callFirstRender: true,
    hasOwner: false
}));
vi.mock('@components/appSelectPeers', async () => {
    return {
        default: class {
            constructor(options) {
                if (mocks.callFirstRender) {
                    options.onFirstRender();
                }
            }
        }
    };
});
import { createSelectorForTab } from '@components/sidebarRight/tabs/participantsSelector';
describe('participants selector', () => {
    it('settles loading from the native selector lifecycle', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.callFirstRender = true;
        let cleanup;
        const result = createSelectorForTab({
            appendTo: document.body,
            managers: {},
            middleware: {
                onClean: (callback) => cleanup = callback
            }
        });
        yield result.loadPromise;
        expect(mocks.hasOwner).toBe(false);
        expect(cleanup).toBeTypeOf('function');
        cleanup();
    }));
    it('settles loading when its middleware is cleaned before first render', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.callFirstRender = false;
        let cleanup;
        const result = createSelectorForTab({
            appendTo: document.body,
            managers: {},
            middleware: {
                onClean: (callback) => cleanup = callback
            }
        });
        cleanup();
        yield expect(result.loadPromise).resolves.toBeUndefined();
    }));
});
