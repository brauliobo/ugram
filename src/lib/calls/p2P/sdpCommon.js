/*
 * SDP helpers for the tgcalls v2 P2P signaling protocol.
 *
 * The tgcalls-v2 engine (p2pCall.ts) was ported from telegram-tt, which works
 * with flat helper functions. This module keeps that function API but is built
 * entirely on tweb's own SDP parser (@lib/calls/sdp) — section splitting and
 * `a=` attribute grouping are tweb's `parseSdp` / `SDPAttributes`; only the
 * protocol-specific shaping (payload types, fingerprints, ssrc groups) lives here.
 */
import SDPAttributes from '@lib/calls/sdp/attributes';
import { parseSdp } from '@lib/calls/sdp/utils';
const SDP_DIRECTIONS = ['sendrecv', 'sendonly', 'recvonly', 'inactive'];
// Split a raw SDP string into its session section + one section per `m=` line,
// using tweb's SDP parser.
export function parseSdpSections(sdp) {
    const parsed = parseSdp(sdp);
    const sections = [{
            kind: 'session',
            mid: undefined,
            lines: parsed.session.lines.map((line) => line.toString()),
            direction: undefined,
            port: 0,
            attributes: new SDPAttributes(parsed.session.lines)
        }];
    parsed.media.forEach((section) => {
        var _a;
        const { attributes } = section;
        sections.push({
            kind: section.mediaType,
            mid: section.mid || undefined,
            lines: section.lines.map((line) => line.toString()),
            direction: SDP_DIRECTIONS.find((direction) => attributes.get(direction).exists),
            port: Number(((_a = section.mediaLineParts) === null || _a === void 0 ? void 0 : _a.port) || 0),
            attributes
        });
    });
    return sections;
}
export function parseBundleMids(sdp) {
    const sessionAttributes = new SDPAttributes(parseSdp(sdp).session.lines);
    const bundle = sessionAttributes.get('group').lines.find((line) => line.startsWith('BUNDLE '));
    return bundle === null || bundle === void 0 ? void 0 : bundle.slice('BUNDLE '.length).split(' ').filter(Boolean);
}
function readAttributeValue(section, key) {
    const attribute = section.attributes.get(key);
    return attribute.exists && attribute.value ? attribute.value : undefined;
}
// Find an `a=<key>:<value>` value, preferring the given section, falling back to
// the session. `prefix` is the legacy `a=<key>:` form the engine passes.
export function findSdpLineValue(sections, prefix, section) {
    const key = prefix.replace(/^a=/, '').replace(/:$/, '');
    if (section) {
        const value = readAttributeValue(section, key);
        if (value !== undefined) {
            return value;
        }
        const sessionSection = sections.find((item) => item.kind === 'session');
        return sessionSection && sessionSection !== section ? readAttributeValue(sessionSection, key) : undefined;
    }
    for (const item of sections) {
        const value = readAttributeValue(item, key);
        if (value !== undefined) {
            return value;
        }
    }
    return undefined;
}
export function getSdpDirection(section) {
    return section.direction;
}
export function getSdpPort(section) {
    return section.port;
}
export function parseFingerprints(sections) {
    const values = new Map();
    sections.forEach((section) => {
        const fingerprint = findSdpLineValue(sections, 'a=fingerprint:', section);
        if (!fingerprint) {
            return;
        }
        const [hash, value] = fingerprint.split(' ');
        const setup = findSdpLineValue(sections, 'a=setup:', section) || 'actpass';
        if (!hash || !value) {
            return;
        }
        values.set(`${hash}:${value}:${setup}`, {
            hash,
            setup,
            fingerprint: value
        });
    });
    return Array.from(values.values());
}
export function parseSsrcGroups(section) {
    return section.attributes.get('ssrc-group').lines.map((line) => {
        const [semantics, ...ssrcs] = line.split(' ');
        return {
            semantics,
            ssrcs: ssrcs.map(Number)
        };
    });
}
export function parseSsrcs(section, shouldIncludeGroups = false) {
    const values = new Set();
    section.attributes.get('ssrc').lines.forEach((line) => {
        const match = line.match(/^\d+/);
        if (match) {
            values.add(Number(match[0]));
        }
    });
    if (shouldIncludeGroups) {
        section.attributes.get('ssrc-group').lines.forEach((line) => {
            var _a;
            (_a = line.match(/\d+/g)) === null || _a === void 0 ? void 0 : _a.forEach((value) => {
                values.add(Number(value));
            });
        });
    }
    return Array.from(values);
}
export function parseExtmaps(section) {
    return section.attributes.get('extmap').lines.map((line) => {
        const [, rawId, uri] = line.match(/^(\d+)(?:\/[^\s]+)?\s(.+)$/) || [];
        if (!rawId || !uri) {
            throw new Error('Failed parsing SDP RTP extension');
        }
        return {
            id: Number(rawId),
            uri
        };
    });
}
export function parsePayloadTypes(section) {
    const payloadTypes = section.attributes.get('rtpmap').lines.map((line) => {
        const [, rawId, name, rawClockrate, rawChannels] = line.match(/^(\d+)\s([^/]+)\/(\d+)(?:\/(\d+))?/) || [];
        if (!rawId || !name || !rawClockrate) {
            throw new Error('Failed parsing SDP payload type');
        }
        return {
            id: Number(rawId),
            name,
            clockrate: Number(rawClockrate),
            channels: rawChannels ? Number(rawChannels) : 0
        };
    });
    payloadTypes.forEach((payloadType) => {
        const parameters = parsePayloadParameters(section, payloadType.id);
        const feedbackTypes = parseFeedbackTypes(section, payloadType.id);
        if (Object.keys(parameters).length) {
            payloadType.parameters = parameters;
        }
        if (feedbackTypes.length) {
            payloadType.feedbackTypes = feedbackTypes;
        }
    });
    return payloadTypes;
}
// Compact SDP description for debug logging.
export function summarizeSdp(sdp, shouldIncludeSsrcGroups = false) {
    return parseSdpSections(sdp).filter((section) => section.kind !== 'session').map((section) => {
        return {
            kind: section.kind,
            mid: section.mid,
            port: section.port,
            direction: section.direction,
            payloads: (section.lines[0] || '').split(' ').slice(3),
            ssrcs: parseSsrcs(section, shouldIncludeSsrcGroups)
        };
    });
}
function parsePayloadParameters(section, payloadId) {
    var _a;
    const parameters = {};
    const prefix = `${payloadId} `;
    const rawParameters = (_a = section.attributes.get('fmtp').lines.find((line) => line.startsWith(prefix))) === null || _a === void 0 ? void 0 : _a.slice(prefix.length);
    if (!rawParameters) {
        return parameters;
    }
    rawParameters.split(';').forEach((item) => {
        const trimmed = item.trim();
        const separatorIndex = trimmed.indexOf('=');
        if (separatorIndex === -1) {
            return;
        }
        const key = trimmed.slice(0, separatorIndex);
        const value = trimmed.slice(separatorIndex + 1);
        if (key && value) {
            parameters[key] = value;
        }
    });
    return parameters;
}
function parseFeedbackTypes(section, payloadId) {
    const prefix = `${payloadId} `;
    return section.attributes.get('rtcp-fb').lines.filter((line) => line.startsWith(prefix)).map((line) => {
        const [type, subtype] = line.slice(prefix.length).split(' ');
        return {
            type,
            subtype: subtype || ''
        };
    });
}
