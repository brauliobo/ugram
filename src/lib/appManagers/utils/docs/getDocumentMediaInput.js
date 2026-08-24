export default function getMediaInput(doc) {
    return {
        _: 'inputMediaDocument',
        id: {
            _: 'inputDocument',
            id: doc.id,
            access_hash: doc.access_hash,
            file_reference: doc.file_reference
        },
        ttl_seconds: 0,
        pFlags: {}
    };
}
