import { splitDeepPath } from '@helpers/object/setDeepProperty';
export default function getDeepProperty(object, key) {
    const splitted = Array.isArray(key) ? key : splitDeepPath(key);
    let o = object;
    for (const key of splitted) {
        o = o === null || o === void 0 ? void 0 : o[key];
        if (!o) {
            break;
        }
    }
    return o;
}
