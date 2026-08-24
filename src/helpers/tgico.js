export const TGICO_CLASS = 'tgico';
export default function tgico(icon) {
    return [TGICO_CLASS, _tgico(icon)];
}
export function _tgico(icon) {
    return TGICO_CLASS + '-' + icon;
}
export function tgico_(icon) {
    return tgico(icon).join(' ');
}
