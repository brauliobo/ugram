import { T_ME_PREFIXES } from '@appManagers/constants';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import cancelEvent from '@helpers/dom/cancelEvent';
import parseUriParams from '@helpers/string/parseUriParams';
export const UNSAFE_ANCHOR_LINK_TYPES = new Set([
    'showMaskedAlert',
    'execBotCommand'
]);
export default function addAnchorListener(options) {
    window[(options.protocol ? options.protocol + '_' : '') + options.name] = (element, e) => {
        !options.noCancelEvent && cancelEvent(null);
        let href = element.href;
        if (!href) {
            return;
        }
        let pathnameParams;
        let uriParams;
        const u = new URL(href);
        const match = u.host.match(/(.+?)\.t(?:elegram)?\.me/);
        if (match && !T_ME_PREFIXES.has(match[1])) {
            u.pathname = match[1] + (u.pathname === '/' ? '' : u.pathname);
            href = u.toString();
        }
        if (!options.noPathnameParams)
            pathnameParams = new URL(href).pathname.split('/').slice(1);
        if (!options.noUriParams)
            uriParams = parseUriParams(href);
        const masked = element.href !== wrapUrl(element.textContent).url && element.getAttribute('safe') === null;
        const result = options.callback(Object.assign(Object.assign({}, { pathnameParams, uriParams }), { element,
            masked, event: e || window.event }));
        if (!(e === null || e === void 0 ? void 0 : e.isTrusted)) {
            return result;
        }
    };
}
