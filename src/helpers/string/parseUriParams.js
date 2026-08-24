export default function parseUriParams(uri, splitted = uri.split('?')) {
    try {
        const url = new URL(uri);
        const obj = {};
        for (const [key, value] of url.searchParams.entries()) {
            obj[key] = value;
        }
        return obj;
    }
    catch (err) {
        return parseUriParamsLine(splitted === null || splitted === void 0 ? void 0 : splitted[1]);
    }
}
export function parseUriParamsLine(line) {
    const params = {};
    if (!line) {
        return params;
    }
    line.split('&').forEach((item) => {
        const [key, value = ''] = item.split('=');
        params[key] = decodeURIComponent(value);
    });
    return params;
}
