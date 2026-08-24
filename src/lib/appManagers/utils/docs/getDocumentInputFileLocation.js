export default function getDocumentInputFileLocation(doc, thumbSize) {
    return {
        _: 'inputDocumentFileLocation',
        id: doc.id,
        access_hash: doc.access_hash,
        file_reference: doc.file_reference,
        thumb_size: thumbSize
    };
}
