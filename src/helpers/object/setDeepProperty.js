export const DEEP_PATH_JOINER = '\x01';
export function joinDeepPath(...args) {
    return args.join(DEEP_PATH_JOINER);
}
export function splitDeepPath(path) {
    return path.split(DEEP_PATH_JOINER);
}
export default function setDeepProperty(object, key, value, deleteIfUndefined) {
    var _a;
    const splitted = key.split(DEEP_PATH_JOINER);
    const length = splitted.length;
    let lastObject = object /* , fractalPart: string */; // fix fractal number key
    for (let i = 0; i < length - 1; ++i) {
        const part = splitted[i];
        // if(fractalPart) {
        //   part = fractalPart + '.' + part;
        //   fractalPart = undefined;
        // } else if(!Number.isNaN(+part)) {
        //   fractalPart = part;
        //   continue;
        // }
        lastObject = (_a = lastObject[part]) !== null && _a !== void 0 ? _a : (lastObject[part] = {});
    }
    const lastKey = /* (fractalPart ? fractalPart + '.' : '') +  */ splitted[length - 1];
    if (value === undefined && deleteIfUndefined /*  && arguments.length === 2 */) {
        delete lastObject[lastKey];
    }
    else {
        lastObject[lastKey] = value;
    }
}
