import debounce from '@helpers/schedulers/debounce';
import throttle from '@helpers/schedulers/throttle';
import { createEffect, createSignal } from 'solid-js';
import track from './track';
export function createScheduled(value, scheduleWith) {
    const [scheduledValue, setScheduledValue] = createSignal(value());
    const scheduledSet = scheduleWith(() => setScheduledValue(() => value()));
    createEffect(() => {
        track(value);
        scheduledSet();
    });
    return scheduledValue;
}
export function createThrottled(value, delayMs, shouldRunFirst) {
    return createScheduled(value, (callback) => throttle(callback, delayMs, shouldRunFirst));
}
export function createDebounced(value, delayMs, shouldRunFirst, shouldRunLast) {
    return createScheduled(value, (callback) => debounce(callback, delayMs, shouldRunFirst, shouldRunLast));
}
