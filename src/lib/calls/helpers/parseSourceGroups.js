import { toTelegramSource } from '@lib/calls/utils';
export function parseSourceGroups(sdpLines) {
    const sourceGroups = sdpLines.map((str) => {
        const [semantics, ...rest] = str.split(' ');
        return {
            semantics,
            sources: rest.map((ssrc) => toTelegramSource(+ssrc))
        };
    });
    return sourceGroups.length ? sourceGroups : undefined;
}
