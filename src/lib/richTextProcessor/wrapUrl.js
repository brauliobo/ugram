import { PHONE_NUMBER_REG_EXP } from '.';
import { MOUNT_CLASS_TO } from '@config/debug';
import {withUrlProtocol} from '@lib/richTextProcessor/matchUrlProtocol';
import backend from '@backend';
export default function wrapUrl(url, safe) {
    var _a;
    url = withUrlProtocol(url);
    const out = { url };
    let tgMeMatch, telescoPeMatch, tgMatch;
    let onclick;
    /* if(unsafe === 2) {
      url = 'tg://unsafe_url?url=' + encodeURIComponent(url);
    } else  */ if ((tgMeMatch = url.match(/^(?:https?:\/\/)?(?:(.+?)\.)?(?:(?:web|k|z|a)\.)?t(?:elegram)?\.me(?:\/(.+))?/))) {
        const u = new URL(url);
        let prefix = tgMeMatch[1];
        if (prefix && backend.constants.webLinkPrefixes.has(tgMeMatch[1])) {
            prefix = undefined;
        }
        if (prefix) {
            u.pathname = prefix + (u.pathname === '/' ? '' : u.pathname);
        }
        const fullPath = u.pathname.slice(1);
        const path = fullPath.split('/');
        if (path[0] && path[0][0] === '$' && path[0].length > 1) {
            onclick = 'invoice';
        }
        else if (/^\+/.test(fullPath) && !PHONE_NUMBER_REG_EXP.test(fullPath)) { // second regexp is for phone numbers (t.me/+38050...)
            onclick = 'joinchat';
        }
        else if (path[0])
            switch (path[0]) {
                case 'm':
                case 'addlist':
                case 'contact':
                case 'joinchat':
                case 'addtheme':
                case 'addstickers':
                case 'addemoji':
                case 'voicechat':
                case 'call':
                case 'invoice':
                case 'boost':
                case 'giftcode':
                case 'share':
                case 'nft':
                case 'setlanguage':
                case 'addstyle':
                    if (path.length !== 1 && !prefix) {
                        onclick = path[0];
                        break;
                    }
                default:
                    if (path.length <= 2 || ((_a = path[1]) === null || _a === void 0 ? void 0 : _a.match(/^\d+(?:\?(?:comment|thread)=\d+)?$/)) || ['s', 'c', 'a'].includes(path[1])) {
                        onclick = 'im';
                        break;
                    }
                    break;
            }
    }
    else if ((telescoPeMatch = url.match(/^(?:https?:\/\/)?telesco\.pe\/([^/?]+)\/(\d+)/))) {
        onclick = 'im';
    }
    else if ((tgMatch = url.match(/tg:(?:\/\/)?(.+?)(?:\?|$)/))) {
        onclick = 'tg_' + tgMatch[1].split('/')[0];
        if(!window[onclick] && backend.supports('account.promo') && /^tg:(?:\/\/)?[a-z][a-z0-9_]*\/?(?:\?|$)/i.test(url)) {
            onclick = 'tg_unknown';
        }
        switch (tgMatch[1]) {
            // * local
            case 'iv': {
                try {
                    if (!safe) {
                        throw 'unsafe';
                    }
                    // `safe` only means the wire said webpage_id != 0 — the decoded URL itself is unvetted,
                    // so run it through the same protocol filter the incoming url got above
                    const decoded = decodeURIComponent(new URL(url).searchParams.get('url'));
                    out.url = withUrlProtocol(decoded);
                }
                catch (err) {
                    onclick = undefined;
                }
                break;
            }
        }
    } /*  else if(!safe) {
      url = 'tg://unsafe_url?url=' + encodeURIComponent(url);
    } */
    if (!window[onclick]) {
        onclick = undefined;
    }
    out.onclick = onclick;
    return out;
}
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.wrapUrl = wrapUrl);
