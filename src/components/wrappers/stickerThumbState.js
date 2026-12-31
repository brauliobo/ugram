import backend from '@backend';

const convertedStickerThumbBytes = new Map();

export function getConvertedStickerThumbBytes(docId) {
  return docId !== undefined && docId !== null ? convertedStickerThumbBytes.get(docId) : undefined;
}

export function markStickerThumbConverted(docId, bytes) {
  if(docId === undefined || docId === null) {
    return;
  }
  convertedStickerThumbBytes.set(docId, bytes);
}

export function isStickerThumbConverted(doc) {
  if(!doc) {
    return false;
  }
  return convertedStickerThumbBytes.has(doc.id) || backend.model.media.isStickerThumbConverted(doc);
}

export function resolveStickerThumbForPreview(doc, thumb) {
  const convertedBytes = getConvertedStickerThumbBytes(doc?.id);
  if(convertedBytes && thumb) {
    return {...thumb, bytes: convertedBytes};
  }
  return thumb;
}

export function resetConvertedStickerThumbState() {
  convertedStickerThumbBytes.clear();
}
