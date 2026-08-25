const guardStack = [];

function readChildren(children) {
    return typeof children === 'function' ? children() : children;
}

export function createHotReloadGuardScope(value) {
    const entry = {value};
    guardStack.push(entry);
    let disposed = false;

    return () => {
        if(disposed)
            return;
        disposed = true;
        const index = guardStack.indexOf(entry);
        if(index !== -1)
            guardStack.splice(index, 1);
    };
}

export function withHotReloadGuard(value, render) {
    const dispose = createHotReloadGuardScope(value);
    try {
        return render();
    }
    finally {
        dispose();
    }
}

export const SolidJSHotReloadGuardContext = {
    Provider({value, children}) {
        return withHotReloadGuard(value, () => readChildren(children));
    }
};

/**
 * If importing a module causes the page to reload when you make changes in your SolidJS component
 * provide the values through the SolidJSHotReloadGuardProvider
 */
export function useHotReloadGuard() {
    const contextValue = guardStack.length ? guardStack[guardStack.length - 1].value : undefined;
    if(!contextValue)
        throw new Error('useHotReloadGuard should not be used outside a <SolidJSHotReloadGuardProvider />');
    return contextValue;
}
