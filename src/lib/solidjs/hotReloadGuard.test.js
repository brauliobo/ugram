import {
    SolidJSHotReloadGuardContext,
    createHotReloadGuardScope,
    useHotReloadGuard,
    withHotReloadGuard
} from '@lib/solidjs/hotReloadGuard';

describe('framework-neutral hot reload guard', () => {
    it('restores nested scopes after synchronous rendering', () => {
        const outer = {name: 'outer'};
        const inner = {name: 'inner'};

        expect(() => useHotReloadGuard()).toThrow(/outside/);
        const result = withHotReloadGuard(outer, () => {
            expect(useHotReloadGuard()).toBe(outer);
            const nestedResult = withHotReloadGuard(inner, () => useHotReloadGuard());
            expect(useHotReloadGuard()).toBe(outer);
            return nestedResult;
        });

        expect(result).toBe(inner);
        expect(() => useHotReloadGuard()).toThrow(/outside/);
    });

    it('supports provider-compatible children and out-of-order cleanup', () => {
        const outer = {name: 'outer'};
        const inner = {name: 'inner'};
        let observed;
        const rendered = SolidJSHotReloadGuardContext.Provider({
            value: outer,
            children: () => {
                observed = useHotReloadGuard();
                return document.createElement('span');
            }
        });
        const disposeOuter = createHotReloadGuardScope(outer);
        const disposeInner = createHotReloadGuardScope(inner);

        expect(rendered.tagName).toBe('SPAN');
        expect(observed).toBe(outer);
        expect(useHotReloadGuard()).toBe(inner);
        disposeOuter();
        expect(useHotReloadGuard()).toBe(inner);
        disposeInner();
        expect(() => useHotReloadGuard()).toThrow(/outside/);
    });
});
