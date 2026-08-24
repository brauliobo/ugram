export default function getStickerThumbKey(docId, toneIndex) {
    return docId + (toneIndex !== undefined ? '-' + toneIndex : '');
}
