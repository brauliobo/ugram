var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import formatDuration from '@helpers/formatDuration';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import { customTimeOptions, defaultTimeOptions, findMatchingCustomOption } from '@components/sidebarLeft/tabs/autoDeleteMessages/options';
function toAutoDeleteOption(option) {
    return {
        value: option.value,
        duration: option.duration,
        type: option.type
    };
}
export function normalizeAutoDeletePeriod(period) {
    var _a;
    return ((_a = findMatchingCustomOption(period)) === null || _a === void 0 ? void 0 : _a.value) || period;
}
export function createDefaultAutoDeleteOptions() {
    return [
        { value: 0 },
        ...defaultTimeOptions.map(toAutoDeleteOption)
    ];
}
export function createCustomAutoDeleteOptions() {
    return customTimeOptions.map(toAutoDeleteOption);
}
function createCustomOption(period) {
    const matchingOption = findMatchingCustomOption(period);
    return matchingOption ? toAutoDeleteOption(matchingOption) : { value: period };
}
export function createAutoDeleteOptionValues(period) {
    const result = createDefaultAutoDeleteOptions();
    for (let i = result.length - 1; i >= 0; i--) {
        const value = result[i].value;
        if (period === value)
            break;
        if (period > value) {
            result.splice(i + 1, 0, createCustomOption(period));
            break;
        }
    }
    return result;
}
export function getAutoDeleteOptionLabel(option, offLabel) {
    if (option.value === 0)
        return offLabel;
    if (option.duration !== undefined && option.type !== undefined) {
        return wrapFormattedDuration([{
                duration: option.duration,
                type: option.type
            }], true);
    }
    return wrapFormattedDuration(formatDuration(option.value), true);
}
export function createAutoDeleteMessagesController({ initialPeriod, saveDefaultPeriod, onSaved }) {
    const normalizedInitialPeriod = normalizeAutoDeletePeriod(initialPeriod);
    let period = normalizedInitialPeriod;
    let saving = false;
    let disposed = false;
    return {
        getInitialPeriod: () => normalizedInitialPeriod,
        getPeriod: () => period,
        setPeriod(nextPeriod) {
            if (disposed)
                return;
            period = nextPeriod;
        },
        hasChanges: () => period !== normalizedInitialPeriod,
        getOptions: () => createAutoDeleteOptionValues(period),
        isSaving: () => saving,
        save() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed || saving || period === normalizedInitialPeriod)
                    return false;
                saving = true;
                try {
                    yield saveDefaultPeriod(period);
                    onSaved === null || onSaved === void 0 ? void 0 : onSaved(period);
                    return true;
                }
                finally {
                    saving = false;
                }
            });
        },
        dispose() {
            disposed = true;
        }
    };
}
