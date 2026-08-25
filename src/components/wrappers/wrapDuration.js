import I18n, { i18n, join } from '@lib/langPack';
import formatDuration, { DurationType } from '@helpers/formatDuration';
import {DURATION_LANG_KEYS} from '@helpers/durationLangKeys';
export {DURATION_LANG_KEYS};
import toHHMMSS from '@helpers/string/toHHMMSS';
export function wrapFormattedDuration(formatted, plain) {
    if (plain) {
        const strings = formatted.map((d) => I18n.format(DURATION_LANG_KEYS[d.type], true, [d.duration]));
        return join(strings, false, plain);
    }
    const elements = formatted.map((d) => i18n(DURATION_LANG_KEYS[d.type], [d.duration]));
    const fragment = document.createElement('span');
    fragment.append(...join(elements, false));
    return fragment;
}
export function wrapCallDuration(duration, plain) {
    return wrapFormattedDuration(formatDuration(duration, 2), plain);
}
export function wrapLeftDuration(timeLeft) {
    const formatted = formatDuration(timeLeft, 3);
    if (formatted[0].type <= DurationType.Hours) {
        return toHHMMSS(timeLeft, true);
    }
    else {
        formatted.splice(1, Infinity);
        return wrapFormattedDuration(formatted);
    }
}
export function wrapSlowModeLeftDuration(timeLeft) {
    const formatted = formatDuration(timeLeft, 3);
    if (formatted[0].type === DurationType.Seconds) {
        return wrapFormattedDuration(formatted);
    }
    else {
        return toHHMMSS(timeLeft, true);
    }
}
export function wrapStoriesStealthModeDuration(duration) {
    return wrapFormattedDuration(formatDuration(duration, 1));
}
