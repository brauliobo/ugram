import copy from '@helpers/object/copy';
import isObject from '@helpers/object/isObject';
export default function validateInitObject(initObject, currentObject, onReplace, previousKey, ignorePaths, path) {
    for (const key in initObject) {
        const _path = path ? `${path}.${key}` : key;
        if (ignorePaths === null || ignorePaths === void 0 ? void 0 : ignorePaths.has(_path)) {
            continue;
        }
        if (typeof (currentObject[key]) !== typeof (initObject[key])) {
            currentObject[key] = copy(initObject[key]);
            onReplace === null || onReplace === void 0 ? void 0 : onReplace(previousKey || key);
        }
        else if (isObject(initObject[key])) {
            validateInitObject(initObject[key], currentObject[key], onReplace, previousKey || key, ignorePaths, _path);
        }
    }
}
