export default function getDocumentInput(doc) {
    return {
        _: 'inputDocument',
        id: doc.id,
        access_hash: doc.access_hash,
        file_reference: doc.file_reference
    };
}
