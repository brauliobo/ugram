import forEachReverse from '@helpers/array/forEachReverse';
import { logger } from '@lib/logger';
const log = logger('SDP');
export default function filterServerCodecs(mainChannels, data) {
    // ! Need to filter server's extmap for Firefox
    const performExtmap = (channel) => {
        const out = {};
        const extmap = channel.attributes.get('extmap');
        extmap.forEach((extmap) => {
            const id = extmap.key.split('/', 1)[0];
            out[id] = extmap.value;
        });
        return out;
    };
    const codecsToPerform = /* flatten([data, dataPresentation].filter(Boolean).map((data) => {
      return  */ ['audio', 'video'].filter((type) => data[type]).map((type) => ([data[type], type]));
    // }));
    codecsToPerform.forEach(([codec, type]) => {
        const channel = mainChannels.find((line) => line.mediaType === type);
        if (!channel) {
            return;
        }
        const extmap = performExtmap(channel);
        forEachReverse(codec['rtp-hdrexts'], (value, index, arr) => {
            if (extmap[value.id] !== value.uri) {
                arr.splice(index, 1);
                log('filtered extmap', value, index, type);
            }
        });
    });
}
