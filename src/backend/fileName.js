import backend from './runtime';

export function getFileNameByLocation(location, options) {
  return backend.model.media.fileLocationKey(location) + (options?.downloadId ? '_download' : '');
}
export function getFileURL(type, options) {
  return type + '/' + encodeURIComponent(JSON.stringify(options));
}
