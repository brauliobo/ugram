import { createContext, useContext } from 'solid-js';
export const SolidJSHotReloadGuardContext = createContext(null);
export const LockScreenHotReloadGuardContext = createContext(null);
/**
 * If importing a module causes the page to reload when you make changes in your SolidJS component
 * provide the values through the SolidJSHotReloadGuardProvider
 */
export function useHotReloadGuard() {
    const contextValue = useContext(SolidJSHotReloadGuardContext);
    if (!contextValue)
        throw new Error('useHotReloadGuard should not be used outside a <SolidJSHotReloadGuardProvider />');
    return contextValue;
}
export function useLockScreenHotReloadGuard() {
    const contextValue = useContext(LockScreenHotReloadGuardContext) || useContext(SolidJSHotReloadGuardContext);
    if (!contextValue)
        throw new Error('useLockScreenHotReloadGuard should not be used outside a <LockScreenHotReloadGuardProvider />');
    return contextValue;
}
