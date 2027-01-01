import backend from '@backend';

export function getFileNameByLocation(location, options) {
    return backend.model.media.fileLocationKey(location) + (options?.downloadId ? '_download' : '');
}
export function getFileURL(type, options) {
    // console.log('getFileURL', location);
    // const perf = performance.now();
    const encoded = encodeURIComponent(JSON.stringify(options));
    // console.log('getFileURL encode:', performance.now() - perf, encoded);
    return /* '/' +  */ type + '/' + encoded;
}
