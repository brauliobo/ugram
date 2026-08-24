var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import noop from '@helpers/noop';
import { createMemo, createSignal } from 'solid-js';
// ─── Hook ─────────────────────────────────────────────────────────────────────
export function createMutation(mutationFn, options = {}) {
    const [status, setStatus] = createSignal('idle');
    // Wrap in `() =>` setter form so SolidJS never treats a function-typed
    // TData as a signal updater.
    const [data, setData] = createSignal(undefined);
    const [error, setError] = createSignal(undefined);
    // Derived memos — reactive without extra function calls at the call site.
    const isPending = createMemo(() => status() === 'pending');
    const isSuccess = createMemo(() => status() === 'success');
    const isError = createMemo(() => status() === 'error');
    const isIdle = createMemo(() => status() === 'idle');
    const reset = () => {
        setStatus('idle');
        setData(undefined);
        setError(undefined);
    };
    const mutateAsync = (variables) => __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e;
        setStatus('pending');
        setData(undefined);
        setError(undefined);
        try {
            yield ((_a = options.onMutate) === null || _a === void 0 ? void 0 : _a.call(options, variables));
            const result = yield mutationFn(variables);
            setData(() => result); // `() =>` prevents functional-value pitfall
            setStatus('success');
            yield ((_b = options.onSuccess) === null || _b === void 0 ? void 0 : _b.call(options, result, variables));
            yield ((_c = options.onSettled) === null || _c === void 0 ? void 0 : _c.call(options, result, undefined, variables));
            return result;
        }
        catch (err) {
            const typedError = err;
            setError(() => typedError);
            setStatus('error');
            yield ((_d = options.onError) === null || _d === void 0 ? void 0 : _d.call(options, typedError, variables));
            yield ((_e = options.onSettled) === null || _e === void 0 ? void 0 : _e.call(options, undefined, typedError, variables));
            throw err; // re-throw so `mutateAsync` callers can handle it too
        }
    });
    const mutate = (variables) => {
        // Swallow the rejection — state already reflects it.
        mutateAsync(variables).catch(noop);
    };
    return {
        mutate,
        mutateAsync,
        reset,
        data,
        error,
        status,
        isPending,
        isSuccess,
        isError,
        isIdle
    };
}
