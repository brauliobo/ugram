import {createHotReloadGuardValue} from '@lib/solidjs/hotReloadGuardProvider';
import {withHotReloadGuard} from '@lib/solidjs/hotReloadGuard';
/**
 * Runs a synchronous callback with the shared compatibility value in scope.
 */
export function runWithHotReloadGuard(fn) {
    return withHotReloadGuard(createHotReloadGuardValue(), fn);
}
