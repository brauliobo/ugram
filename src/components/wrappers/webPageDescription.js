import backend from '@backend';
import limitSymbols from '@helpers/string/limitSymbols';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';

export default function wrapWebPageDescription(webPage, richTextOptions, isSponsored) {
  if(isSponsored) {
    return wrapRichText(webPage.description || '', Object.assign({}, richTextOptions, {entities: webPage.entities}));
  }
  richTextOptions ??= {};
  richTextOptions.isTrustedLink ??= (url) => backend.session.peekIsTrustedWebPageUrl(url);
  const shortDescriptionText = limitSymbols(webPage.description || '', 150, 180);
  return wrapRichText(shortDescriptionText, richTextOptions);
}
