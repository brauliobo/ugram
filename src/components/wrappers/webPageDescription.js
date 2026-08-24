import limitSymbols from '@helpers/string/limitSymbols';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import { appState } from '@stores/appState';
import { untrack } from 'solid-js';
export default function wrapWebPageDescription(webPage, richTextOptions, isSponsored) {
    var _a;
    if (isSponsored) {
        return wrapRichText(webPage.description || '', Object.assign(Object.assign({}, richTextOptions), { entities: webPage.entities }));
    }
    richTextOptions !== null && richTextOptions !== void 0 ? richTextOptions : (richTextOptions = {});
    (_a = richTextOptions.whitelistedDomains) !== null && _a !== void 0 ? _a : (richTextOptions.whitelistedDomains = untrack(() => { var _a; return (_a = appState.appConfig) === null || _a === void 0 ? void 0 : _a.whitelisted_domains; }));
    const shortDescriptionText = limitSymbols(webPage.description || '', 150, 180);
    return wrapRichText(shortDescriptionText, richTextOptions);
}
