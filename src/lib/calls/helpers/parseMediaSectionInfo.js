import { toTelegramSource } from '@lib/calls/utils';
import { parseSourceGroups } from '@lib/calls/helpers/parseSourceGroups';
export default function parseMediaSectionInfo(sdp, channel) {
    const clientInfo = channel.lookupAttributeKeys({
        'ice-ufrag': true,
        'ice-pwd': true,
        'fingerprint': true,
        'setup': true,
        'ssrc': true,
        'mid': true,
        'ssrc-group': false
    });
    if (!clientInfo.fingerprint) { // support Firefox
        const line = sdp.session.lines.find((line) => { var _a; return ((_a = line.parsed) === null || _a === void 0 ? void 0 : _a.key) === 'fingerprint'; });
        clientInfo.fingerprint = line.parsed.value;
    }
    const telegramSourceGroups = parseSourceGroups(clientInfo['ssrc-group']);
    const [hash, fingerprint] = clientInfo.fingerprint.split(' ', 2);
    const ssrc = clientInfo.ssrc && toTelegramSource(+clientInfo.ssrc.split(' ', 1)[0]);
    // ssrc = telegramSourceGroups ? telegramSourceGroups[0].sources[0] : ssrc;
    return {
        raw: clientInfo,
        ufrag: clientInfo['ice-ufrag'],
        pwd: clientInfo['ice-pwd'],
        fingerprint: {
            fingerprint,
            setup: clientInfo.setup,
            hash
        },
        source: ssrc,
        sourceGroups: telegramSourceGroups,
        mid: clientInfo.mid
    };
}
