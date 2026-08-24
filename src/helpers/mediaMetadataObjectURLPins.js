import { pinObjectURL } from '@helpers/objectUrl';
import { isObjectURL } from '@helpers/objectUrlUtils';
// * MediaSession artwork has no DOM element and the OS fetches it lazily, so
// * its blob URLs must stay pinned for as long as the metadata is current.
export default function createMediaMetadataObjectURLPins(setMetadata = (metadata) => {
    navigator.mediaSession.metadata = metadata;
}) {
    let pins = new Map();
    return (metadata) => {
        var _a;
        const nextPins = new Map();
        const createdPins = [];
        for (const { src } of (_a = metadata === null || metadata === void 0 ? void 0 : metadata.artwork) !== null && _a !== void 0 ? _a : []) {
            if (isObjectURL(src) && !nextPins.has(src)) {
                let unpin = pins.get(src);
                if (!unpin) {
                    createdPins.push(unpin = pinObjectURL(src));
                }
                nextPins.set(src, unpin);
            }
        }
        try {
            setMetadata(metadata);
        }
        catch (error) {
            createdPins.forEach((unpin) => unpin());
            throw error;
        }
        for (const [url, unpin] of pins) {
            if (!nextPins.has(url)) {
                unpin();
            }
        }
        pins = nextPins;
    };
}
