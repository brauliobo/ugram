var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import getDeepProperty from '@helpers/object/getDeepProperty';
import asyncThrottle from '@helpers/schedulers/asyncThrottle';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { createEffect, createSignal } from 'solid-js';
export const Optional = {
    value: (value) => ({ hasValue: true, value }),
    none: () => ({ hasValue: false })
};
export function createStoredValue({ key, defaultValue, validate, skipSaving = () => false }) {
    const { useAppSettings } = useHotReloadGuard();
    const [appSettings, setAppSettings] = useAppSettings();
    let initialValue = defaultValue;
    try {
        const raw = getDeepProperty(appSettings.mediaEditor, key);
        if (raw !== undefined) {
            const parsed = validate(raw);
            if (parsed.hasValue) {
                initialValue = parsed.value;
            }
        }
    }
    catch (_a) { }
    const [value, setValue] = createSignal(initialValue);
    const throttledSave = asyncThrottle(() => __awaiter(this, void 0, void 0, function* () {
        try {
            if (key instanceof Array) {
                yield setAppSettings('mediaEditor', ...key, value());
            }
            else {
                yield setAppSettings('mediaEditor', key, value());
            }
        }
        catch (_a) { }
    }), 0);
    createEffect(() => {
        const current = value();
        if (skipSaving(current))
            return;
        throttledSave();
    });
    return [value, setValue];
}
