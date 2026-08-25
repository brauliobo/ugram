import limitSymbols from '@helpers/string/limitSymbols';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {getAppState} from '@stores/appStateSource';
import resolveValue from '@helpers/resolveValue';
export default function wrapWebPageDescription(webPage, richTextOptions, isSponsored) {
    var _a;
    if (isSponsored) {
        return wrapRichText(webPage.description || '', Object.assign(Object.assign({}, richTextOptions), { entities: webPage.entities }));
    }
    richTextOptions !== null && richTextOptions !== void 0 ? richTextOptions : (richTextOptions = {});
    richTextOptions.whitelistedDomains ??= resolveValue(getAppState().appConfig?.whitelisted_domains);
    const shortDescriptionText = limitSymbols(webPage.description || '', 150, 180);
    return wrapRichText(shortDescriptionText, richTextOptions);
}
