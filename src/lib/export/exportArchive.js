import {strToU8, zipSync} from 'fflate';

export function isBinaryData(value) {
  return value instanceof Uint8Array || ArrayBuffer.isView(value) || value instanceof ArrayBuffer;
}

export function toUint8Array(value) {
  if(value instanceof Uint8Array) return value;
  if(ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if(value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  return strToU8(String(value ?? ''));
}

export function createZipArchive(entries) {
  const files = {};
  for(const [path, value] of Object.entries(entries || {})) {
    if(!path || value === undefined || value === null) continue;
    const normalizedPath = String(path).replace(/^\/+/, '');
    if(!normalizedPath) continue;
    if(isBinaryData(value)) {
      files[normalizedPath] = [toUint8Array(value), {level: 0}];
    } else {
      files[normalizedPath] = [toUint8Array(value), {level: 6}];
    }
  }
  return zipSync(files);
}
